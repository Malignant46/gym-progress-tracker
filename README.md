# Gym Progress Tracker

A beginner-friendly workout logging app built with Python, Flask, SQLite, HTML, CSS, and JavaScript.

## What this first version does

- Records a workout date.
- Lets you add exercises and as many sets as you need.
- Saves each set's weight in kilograms and rep count to SQLite.
- Shows recent workout history and totals for workouts, sets, and volume.
- Charts the heaviest set for each exercise across workouts.
- Suggests a simple next step using an 8–12 rep range.
- Lets you delete a workout.

This version is for local use on one computer. It does not have accounts or cloud sync. The database is created in the instance folder the first time the app runs.

## Run it on Windows

1. Install Python 3.10 or newer.
2. Open a terminal in this folder.
3. Create and activate a virtual environment:

   py -m venv .venv
   .venv\Scripts\Activate.ps1

4. Install Flask:

   python -m pip install -r requirements.txt

5. Start the app:

   python app.py

6. Open http://127.0.0.1:5000 in your browser.

If PowerShell blocks activation, run .venv\Scripts\activate.bat from Command Prompt instead.

## Run it on macOS or Linux

   python3 -m venv .venv
   source .venv/bin/activate
   python -m pip install -r requirements.txt
   python app.py

Then open http://127.0.0.1:5000.

## How the project is organized

- app.py contains the Flask routes, input checks, and SQLite queries.
- templates/index.html contains the page structure and workout form.
- static/style.css controls the page layout and appearance.
- static/app.js adds and removes exercise and set rows in the form.
- instance/gym_progress.db is created automatically when the app starts. It is ignored by Git because it contains workout entries.

## Data model

- workouts: one row per saved training session.
- exercises: one row per exercise name.
- workout_sets: one row per set, linked to a workout and an exercise.

Volume is calculated as weight_kg times reps. Bodyweight movements can be logged with 0 kg; they count as sets and reps but add zero to the volume total.

## How the progression suggestion works

The app uses a simple double-progression example: build each logged set toward 12 reps. If every set in the latest session reached 12, it suggests adding 2.5 kg next time. Otherwise, it suggests repeating the loads and trying for one more rep on sets below 12. Adjust the suggestion for the exercise, equipment, and your own training plan.

## Further project milestones

1. Make the rep range and weight increase configurable.
2. Add kg/lb conversion and a JSON backup export.
3. Add project screenshots and a short explanation of a bug or design decision you solved.
