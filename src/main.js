import './styles/main.scss';
import CoffretReveal from './scripts/CoffretReveal.js';

document.querySelectorAll('[data-coffret="container"]').forEach((container) => {
  new CoffretReveal(container);
});
