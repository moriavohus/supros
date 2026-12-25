/**
 * How we work: этапы раскрываются по нажатию на строку, открыт не больше
 * чем один. Переходы — в Process.css, без скрипта открыты все этапы.
 */

const section = document.querySelector('.O_Process');
const steps = section ? [...section.querySelectorAll('.M_ProcessStep')] : [];
const buttons = steps.map((step) => step.querySelector('button'));

const open = (index) => {
  steps.forEach((step, i) => {
    step.classList.toggle('is-active', i === index);
    buttons[i].setAttribute('aria-expanded', String(i === index));
  });
};

buttons.forEach((button, index) => {
  button.addEventListener('click', () => {
    open(steps[index].classList.contains('is-active') ? -1 : index);
  });
});
