document.addEventListener("DOMContentLoaded", function () {
  const cardsContainer = document.getElementById("exerciseCards");
  const addExerciseButton = document.getElementById("addExercise");
  const emptyNote = document.getElementById("emptyExercises");
  const workoutForm = document.getElementById("workoutForm");
  const progressSelect = document.getElementById("progressExercise");
  const progressChart = document.getElementById("progressChart");
  const progressDescription = document.getElementById("progressDescription");
  const progressDataElement = document.getElementById("progressData");
  const progressData = progressDataElement ? JSON.parse(progressDataElement.textContent) : [];
  let nextExerciseIndex = cardsContainer.querySelectorAll("[data-exercise-card]").length;

  function createSetRow(exerciseIndex, setNumber) {
    const row = document.createElement("div");
    row.className = "set-row";
    row.innerHTML =
      '<span class="set-number">Set ' + setNumber + "</span>" +
      '<label class="sr-only" for="weight-' + exerciseIndex + "-" + setNumber + '">Set ' + setNumber + " weight in kilograms</label>" +
      '<input class="weight-input" id="weight-' + exerciseIndex + "-" + setNumber + '" name="weight_' + exerciseIndex + '" type="number" min="0" step="0.25" value="0" required>' +
      '<label class="sr-only" for="reps-' + exerciseIndex + "-" + setNumber + '">Set ' + setNumber + " reps</label>" +
      '<input class="reps-input" id="reps-' + exerciseIndex + "-" + setNumber + '" name="reps_' + exerciseIndex + '" type="number" min="1" step="1" placeholder="Reps" required>' +
      '<button class="remove-set icon-button" type="button" aria-label="Remove set">−</button>';
    return row;
  }

  function renumberSets(card) {
    const exerciseIndex = card.dataset.index;
    const rows = Array.from(card.querySelectorAll(".set-row"));
    rows.forEach(function (row, index) {
      const setNumber = index + 1;
      row.querySelector(".set-number").textContent = "Set " + setNumber;
      const weight = row.querySelector(".weight-input");
      const reps = row.querySelector(".reps-input");
      const weightId = "weight-" + exerciseIndex + "-" + setNumber;
      const repsId = "reps-" + exerciseIndex + "-" + setNumber;
      weight.id = weightId;
      weight.name = "weight_" + exerciseIndex;
      weight.previousElementSibling.htmlFor = weightId;
      weight.previousElementSibling.textContent = "Set " + setNumber + " weight in kilograms";
      reps.id = repsId;
      reps.name = "reps_" + exerciseIndex;
      reps.previousElementSibling.htmlFor = repsId;
      reps.previousElementSibling.textContent = "Set " + setNumber + " reps";
      row.querySelector(".remove-set").disabled = rows.length === 1;
    });
  }

  function createExerciseCard(exerciseIndex) {
    const card = document.createElement("article");
    card.className = "exercise-card";
    card.dataset.exerciseCard = "";
    card.dataset.index = String(exerciseIndex);
    card.innerHTML =
      '<div class="exercise-heading">' +
        '<label class="sr-only" for="exercise-name-' + exerciseIndex + '">Exercise name</label>' +
        '<input class="exercise-name" id="exercise-name-' + exerciseIndex + '" name="exercise_name[]" type="text" maxlength="80" placeholder="e.g. Barbell squat" required>' +
        '<button class="remove-exercise text-button" type="button" aria-label="Remove exercise">Remove</button>' +
      '</div>' +
      '<div class="set-labels" aria-hidden="true"><span>Set</span><span>Weight (kg)</span><span>Reps</span><span></span></div>' +
      '<div class="set-rows"></div>' +
      '<div class="exercise-actions"><button class="add-set text-button" type="button">+ Add set</button></div>';
    const rows = card.querySelector(".set-rows");
    rows.appendChild(createSetRow(exerciseIndex, 1));
    rows.appendChild(createSetRow(exerciseIndex, 2));
    rows.appendChild(createSetRow(exerciseIndex, 3));
    cardsContainer.appendChild(card);
    return card;
  }

  function updateEmptyNote() {
    emptyNote.hidden = cardsContainer.querySelectorAll("[data-exercise-card]").length > 0;
  }

  function shortDate(value) {
    const date = new Date(value + "T12:00:00");
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function drawProgressChart() {
    const selectedName = progressSelect.value;
    const exercise = progressData.find(function (item) {
      return item.name === selectedName;
    });
    progressChart.replaceChildren();

    if (!exercise || exercise.sessions.length === 0) {
      progressChart.className = "progress-chart chart-empty";
      progressChart.textContent = "Save a workout to see progress for this exercise.";
      progressDescription.textContent = "";
      return;
    }

    const sessions = exercise.sessions;
    const bestWeight = Math.max.apply(null, sessions.map(function (session) {
      return Number(session.weight);
    }));

    if (sessions.length === 1) {
      progressChart.className = "progress-chart chart-empty";
      progressChart.textContent = "Log this exercise again to see a progress line.";
      progressDescription.textContent =
        "Heaviest set so far: " + bestWeight + " kg on " + shortDate(sessions[0].date) + ".";
      return;
    }

    progressChart.className = "progress-chart";
    progressDescription.textContent = "Each point shows the heaviest set logged in that workout.";

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 720 280");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Heaviest set in kilograms by workout for " + exercise.name);

    const width = 720;
    const height = 280;
    const left = 56;
    const right = 20;
    const top = 18;
    const bottom = 42;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const values = sessions.map(function (session) { return Number(session.weight); });
    const maximum = Math.max(1, Math.max.apply(null, values) * 1.15);
    const points = values.map(function (value, index) {
      return {
        x: left + index * plotWidth / (values.length - 1),
        y: top + plotHeight - value * plotHeight / maximum,
        value: value,
        session: sessions[index]
      };
    });

    function addSvgElement(tag, attributes, text) {
      const element = document.createElementNS(svgNS, tag);
      Object.keys(attributes).forEach(function (key) {
        element.setAttribute(key, attributes[key]);
      });
      if (text !== undefined) element.textContent = text;
      svg.appendChild(element);
      return element;
    }

    [0, 0.25, 0.5, 0.75, 1].forEach(function (fraction) {
      const y = top + plotHeight - fraction * plotHeight;
      addSvgElement("line", {
        x1: left, y1: y, x2: width - right, y2: y, class: "chart-grid-line"
      });
      addSvgElement("text", {
        x: left - 9, y: y + 4, "text-anchor": "end", class: "chart-axis-label"
      }, (maximum * fraction).toFixed(0));
    });

    addSvgElement("line", {
      x1: left, y1: top, x2: left, y2: top + plotHeight, class: "chart-axis-line"
    });

    addSvgElement("polyline", {
      points: points.map(function (point) { return point.x + "," + point.y; }).join(" "),
      class: "chart-progress-line"
    });

    points.forEach(function (point) {
      const circle = addSvgElement("circle", {
        cx: point.x, cy: point.y, r: 5, class: "chart-point"
      });
      const title = document.createElementNS(svgNS, "title");
      title.textContent = shortDate(point.session.date) + ": " + point.value + " kg";
      circle.appendChild(title);
    });

    addSvgElement("text", {
      x: left, y: height - 12, class: "chart-axis-label"
    }, shortDate(sessions[0].date));
    addSvgElement("text", {
      x: width - right, y: height - 12, "text-anchor": "end", class: "chart-axis-label"
    }, shortDate(sessions[sessions.length - 1].date));

    progressChart.appendChild(svg);
  }

  addExerciseButton.addEventListener("click", function () {
    const card = createExerciseCard(nextExerciseIndex);
    nextExerciseIndex += 1;
    updateEmptyNote();
    card.querySelector(".exercise-name").focus();
  });

  cardsContainer.addEventListener("click", function (event) {
    const card = event.target.closest("[data-exercise-card]");
    if (!card) return;

    if (event.target.closest(".add-set")) {
      const rows = card.querySelector(".set-rows");
      rows.appendChild(createSetRow(card.dataset.index, rows.children.length + 1));
      renumberSets(card);
    } else if (event.target.closest(".remove-set")) {
      const rows = card.querySelector(".set-rows");
      if (rows.children.length > 1) {
        event.target.closest(".set-row").remove();
        renumberSets(card);
      }
    } else if (event.target.closest(".remove-exercise")) {
      card.remove();
      updateEmptyNote();
    }
  });

  workoutForm.addEventListener("submit", function () {
    const cards = Array.from(cardsContainer.querySelectorAll("[data-exercise-card]"));
    cards.forEach(function (card, exerciseIndex) {
      card.dataset.index = String(exerciseIndex);
      renumberSets(card);
      card.querySelectorAll(".weight-input").forEach(function (input) {
        input.name = "weight_" + exerciseIndex;
      });
      card.querySelectorAll(".reps-input").forEach(function (input) {
        input.name = "reps_" + exerciseIndex;
      });
    });
  });

  cardsContainer.querySelectorAll("[data-exercise-card]").forEach(renumberSets);
  updateEmptyNote();
  progressSelect.addEventListener("change", drawProgressChart);
  drawProgressChart();
});
