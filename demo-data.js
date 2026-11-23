(function(){
// Seeded demo objects — cached sample answers, clearly labelled DEMO in the UI.
// These run with no API key and no network to Google.
const DEMO_OBJECTS = [
  {
    id: "fan",
    title: "Ceiling fan",
    image: "assets/demo-fan.svg",
    question: "Why is it humming but not spinning?",
    answer: {
      whatItSees: "A four-blade ceiling fan, switched on but still.",
      spokenAnswer: "It hums but does not spin, which usually means the capacitor has failed, or the blades are stuck. Try the checks below. If you hear a burning smell or see sparks, switch it off at the wall and call an electrician.",
      steps: [
        "Switch the fan off and give the blades a gentle push by hand — if they spin freely, the motor is probably fine.",
        "Check the pull-chain or remote speed setting is not stuck on the lowest speed.",
        "Look for dust packed around the motor housing and wipe it off with the power off.",
        "If it still only hums, the start capacitor has most likely failed — that is a cheap part, but replacing it means opening the housing, so get an electrician to do it.",
      ],
      safety: "caution",
      confidence: "medium",
    },
  },
  {
    id: "plant",
    title: "Potted plant",
    image: "assets/demo-plant.svg",
    question: "Is this plant overwatered?",
    answer: {
      whatItSees: "A potted houseplant with yellowing lower leaves and damp soil.",
      spokenAnswer: "Yes, it looks overwatered. The lower leaves are yellowing and the soil is still wet. Let it dry out before you water again, and check the pot drains freely.",
      steps: [
        "Do not water again until the top 3 cm of soil feels dry to the touch.",
        "Tip the pot and check water is not sitting in the saucer — empty it.",
        "Move it somewhere with bright, indirect light and some airflow.",
        "If a leaf is fully yellow and soft, snip it off at the base so the plant stops feeding it.",
      ],
      safety: "ok",
      confidence: "medium",
    },
  },
  {
    id: "menu",
    title: "Telugu menu",
    image: "assets/demo-menu.svg",
    question: "What does this menu say, and what should I order?",
    answer: {
      whatItSees: "A Telugu restaurant menu: pulihora, gongura pickle and masala dosa, priced ₹60 to ₹90.",
      spokenAnswer: "This is a small Telugu menu. Pulihora is tamarind rice, eighty rupees. Gongura pickle is a sour sorrel-leaf pickle, sixty rupees. Masala dosa is ninety rupees. If you want one filling dish, order the masala dosa.",
      steps: [
        "Pulihora (₹80) — tangy tamarind rice, a good light lunch.",
        "Gongura pachadi (₹60) — sharp and sour; a side, not a main.",
        "Masala dosa (₹90) — the filling choice if you are hungry.",
      ],
      safety: "ok",
      confidence: "high",
    },
  },
];

globalThis.PA_DEMO = DEMO_OBJECTS;

})();
