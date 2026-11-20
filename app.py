"""A small Flask app for recording gym workouts."""

from datetime import date
import os
from pathlib import Path
import sqlite3

from flask import Flask, flash, g, redirect, render_template, request, url_for


app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("FLASK_SECRET_KEY", "local-development-key")
app.config["DATABASE"] = str(Path(app.instance_path) / "gym_progress.db")


def get_db():
    """Open one database connection for the current request."""
    if "db" not in g:
        g.db = sqlite3.connect(app.config["DATABASE"])
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(error=None):
    """Close the request's database connection when Flask is done."""
    database = g.pop("db", None)
    if database is not None:
        database.close()


def init_db():
    """Create the tables the first time the app runs."""
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    database = get_db()
    database.executescript(
        """
        CREATE TABLE IF NOT EXISTS workouts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            workout_date TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS exercises (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE COLLATE NOCASE
        );

        CREATE TABLE IF NOT EXISTS workout_sets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            workout_id INTEGER NOT NULL,
            exercise_id INTEGER NOT NULL,
            set_number INTEGER NOT NULL,
            weight_kg REAL NOT NULL CHECK (weight_kg >= 0),
            reps INTEGER NOT NULL CHECK (reps >= 1),
            FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE,
            FOREIGN KEY (exercise_id) REFERENCES exercises(id)
        );
        """
    )
    database.commit()


with app.app_context():
    init_db()


def load_recent_workouts(limit=20):
    """Return recent workouts with their exercises and sets grouped together."""
    database = get_db()
    rows = database.execute(
        """
        SELECT id, workout_date
        FROM workouts
        ORDER BY workout_date DESC, id DESC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()

    workouts = []
    for row in rows:
        set_rows = database.execute(
            """
            SELECT e.name, s.set_number, s.weight_kg, s.reps
            FROM workout_sets AS s
            JOIN exercises AS e ON e.id = s.exercise_id
            WHERE s.workout_id = ?
            ORDER BY e.name COLLATE NOCASE, s.set_number
            """,
            (row["id"],),
        ).fetchall()

        exercise_map = {}
        for set_row in set_rows:
            name = set_row["name"]
            if name not in exercise_map:
                exercise_map[name] = {"name": name, "sets": []}
            exercise_map[name]["sets"].append(
                {
                    "number": set_row["set_number"],
                    "weight": set_row["weight_kg"],
                    "reps": set_row["reps"],
                }
            )

        workouts.append(
            {
                "id": row["id"],
                "date": row["workout_date"],
                "exercises": list(exercise_map.values()),
            }
        )
    return workouts


def load_progress_data():
    """Return the heaviest logged set for each exercise and workout."""
    rows = get_db().execute(
        """
        SELECT e.name, w.workout_date, w.id AS workout_id, MAX(s.weight_kg) AS best_weight
        FROM workout_sets AS s
        JOIN exercises AS e ON e.id = s.exercise_id
        JOIN workouts AS w ON w.id = s.workout_id
        GROUP BY e.id, w.id
        ORDER BY e.name COLLATE NOCASE, w.workout_date, w.id
        """
    ).fetchall()

    grouped = {}
    for row in rows:
        grouped.setdefault(row["name"], []).append(
            {"date": row["workout_date"], "weight": row["best_weight"]}
        )
    return [{"name": name, "sessions": sessions} for name, sessions in grouped.items()]


def load_next_steps():
    """Suggest a simple next step from each exercise's latest logged session."""
    database = get_db()
    exercises = database.execute(
        """
        SELECT DISTINCT e.id, e.name
        FROM exercises AS e
        JOIN workout_sets AS s ON s.exercise_id = e.id
        ORDER BY e.name COLLATE NOCASE
        """
    ).fetchall()

    suggestions = []
    for exercise in exercises:
        latest_workout = database.execute(
            """
            SELECT w.id, w.workout_date
            FROM workouts AS w
            JOIN workout_sets AS s ON s.workout_id = w.id
            WHERE s.exercise_id = ?
            ORDER BY w.workout_date DESC, w.id DESC
            LIMIT 1
            """,
            (exercise["id"],),
        ).fetchone()
        sets = database.execute(
            """
            SELECT weight_kg, reps
            FROM workout_sets
            WHERE workout_id = ? AND exercise_id = ?
            ORDER BY set_number
            """,
            (latest_workout["id"], exercise["id"]),
        ).fetchall()

        if all(logged_set["reps"] >= 12 for logged_set in sets):
            if all(logged_set["weight_kg"] == 0 for logged_set in sets):
                message = (
                    "Every set reached 12 reps. Add a small amount of external load if "
                    "suitable, or choose a slightly harder variation."
                )
            else:
                message = (
                    "Every set reached 12 reps. Try adding 2.5 kg next time, then build "
                    "back up through the rep range."
                )
        else:
            message = (
                "Repeat your current loads and aim for one more rep on each set below 12."
            )

        suggestions.append(
            {
                "name": exercise["name"],
                "date": latest_workout["workout_date"],
                "message": message,
            }
        )
    return suggestions


@app.get("/")
def home():
    database = get_db()
    stats = database.execute(
        """
        SELECT
            COUNT(DISTINCT workout_id) AS workout_count,
            COUNT(*) AS set_count,
            COALESCE(SUM(weight_kg * reps), 0) AS total_volume
        FROM workout_sets
        """
    ).fetchone()

    return render_template(
        "index.html",
        today=date.today().isoformat(),
        stats=stats,
        workouts=load_recent_workouts(),
        progress_data=load_progress_data(),
        next_steps=load_next_steps(),
    )


@app.post("/workouts")
def save_workout():
    workout_date = request.form.get("workout_date", "").strip()
    exercise_names = request.form.getlist("exercise_name[]")

    try:
        date.fromisoformat(workout_date)
    except ValueError:
        flash("Choose a valid workout date.", "error")
        return redirect(url_for("home"))

    if not exercise_names:
        flash("Add at least one exercise before saving.", "error")
        return redirect(url_for("home"))

    parsed_exercises = []
    for index, raw_name in enumerate(exercise_names):
        name = " ".join(raw_name.split())
        if not name or len(name) > 80:
            flash("Each exercise needs a name of 1 to 80 characters.", "error")
            return redirect(url_for("home"))

        weights = request.form.getlist("weight_" + str(index))
        reps_values = request.form.getlist("reps_" + str(index))
        if not weights or len(weights) != len(reps_values):
            flash("Each exercise needs at least one complete set.", "error")
            return redirect(url_for("home"))

        sets = []
        for set_number, (raw_weight, raw_reps) in enumerate(zip(weights, reps_values), start=1):
            try:
                weight = float(raw_weight)
                reps = int(raw_reps)
            except (TypeError, ValueError):
                flash("Enter a valid weight and whole number of reps for every set.", "error")
                return redirect(url_for("home"))

            if weight < 0 or reps < 1:
                flash("Weight must be 0 or more, and reps must be at least 1.", "error")
                return redirect(url_for("home"))

            sets.append({"number": set_number, "weight": weight, "reps": reps})

        parsed_exercises.append({"name": name, "sets": sets})

    database = get_db()
    workout_cursor = database.execute(
        "INSERT INTO workouts (workout_date) VALUES (?)",
        (workout_date,),
    )
    workout_id = workout_cursor.lastrowid

    for exercise in parsed_exercises:
        database.execute(
            "INSERT OR IGNORE INTO exercises (name) VALUES (?)",
            (exercise["name"],),
        )
        exercise_id = database.execute(
            "SELECT id FROM exercises WHERE name = ? COLLATE NOCASE",
            (exercise["name"],),
        ).fetchone()["id"]

        for logged_set in exercise["sets"]:
            database.execute(
                """
                INSERT INTO workout_sets
                    (workout_id, exercise_id, set_number, weight_kg, reps)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    workout_id,
                    exercise_id,
                    logged_set["number"],
                    logged_set["weight"],
                    logged_set["reps"],
                ),
            )

    database.commit()
    flash("Workout saved. Nice work.", "success")
    return redirect(url_for("home"))


@app.post("/workouts/<int:workout_id>/delete")
def delete_workout(workout_id):
    database = get_db()
    database.execute("DELETE FROM workout_sets WHERE workout_id = ?", (workout_id,))
    cursor = database.execute("DELETE FROM workouts WHERE id = ?", (workout_id,))
    database.commit()

    if cursor.rowcount:
        flash("Workout deleted.", "success")
    else:
        flash("That workout was not found.", "error")
    return redirect(url_for("home"))


if __name__ == "__main__":
    app.run(debug=True)
