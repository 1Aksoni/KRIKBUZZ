try {
  const { score, time } = JSON.parse(localStorage.getItem("krikbuzz.score"));
  document.querySelector("#stamp").textContent =
    "Saved delivery " + score.seq + " · " + new Date(time).toLocaleString();
  document.querySelector("h2").textContent =
    (score.innings === 1 ? "India" : "Australia") +
    " · Innings " +
    score.innings;
  document.querySelector("b").textContent = score.runs + "/" + score.wickets;
  document.querySelector("#rate").textContent =
    score.overs + " overs · Run rate " + score.rate;
  document.querySelector("table").hidden = !score.card;
  for (const p of score.card?.batting || []) {
    const row = document.querySelector("tbody").insertRow();
    for (const cell of [p.name, p.runs, p.balls, p.fours, p.sixes])
      row.insertCell().textContent = String(cell);
  }
  document.querySelector("section").hidden = false;
} catch {
  /* No saved score */
}
window.addEventListener("online", () => location.reload());
