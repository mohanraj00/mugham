import './19-loan-desk.js';

const root = document.documentElement;
const mode = document.getElementById('color-mode');
const density = document.getElementById('density');

function applyAppearance() {
  if (mode.value === '') root.removeAttribute('data-mu-mode');
  else root.setAttribute('data-mu-mode', mode.value);
  root.setAttribute('data-mu-density', density.value);
}

mode.addEventListener('change', applyAppearance);
density.addEventListener('change', applyAppearance);
applyAppearance();
