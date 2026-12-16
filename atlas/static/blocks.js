/* JunyoungJung · 2026-12-16 */
document.addEventListener("click", (event) => {
  const button = event.target instanceof Element
    ? event.target.closest("button[data-atlas-choice]")
    : null;
  const experiment = button?.closest(".atlas-experiment");
  if (!experiment || button.getAttribute("aria-pressed") === "true") return;

  for (const choice of experiment.querySelectorAll("button[data-atlas-choice]")) {
    choice.setAttribute("aria-pressed", String(choice === button));
  }
  for (const feedback of experiment.querySelectorAll("[data-atlas-feedback]")) {
    feedback.hidden = feedback.dataset.atlasFeedback !== button.dataset.atlasChoice;
  }
});
