const header = document.querySelector('#hd');
const menu = document.querySelector('#mn');
const menuButton = document.querySelector('#bg');

if (header) {
  addEventListener('scroll', () => {
    header.classList.toggle('sc', scrollY > 30);
  }, { passive: true });
}

if (menu && menuButton) {
  menuButton.addEventListener('click', () => {
    menu.classList.toggle('open');
  });

  menu.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a')) {
      menu.classList.remove('open');
    }
  });
}

const sections = [...document.querySelectorAll('.c2 section')];

if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });

  sections.forEach((section) => revealObserver.observe(section));

  const navigationLinks = [...document.querySelectorAll('nav a')];
  const navigationObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        navigationLinks.forEach((link) => {
          link.classList.toggle('on', link.getAttribute('href') === `#${entry.target.id}`);
        });
      }
    });
  }, { rootMargin: '-45% 0px -50% 0px' });

  document.querySelectorAll('main section').forEach((section) => navigationObserver.observe(section));
} else {
  sections.forEach((section) => section.classList.add('visible'));
}

const contactForm = document.querySelector('#fm');

if (contactForm instanceof HTMLFormElement) {
  const submitButton = contactForm.querySelector('.form-submit');
  const submitLabel = submitButton?.querySelector('span');
  const status = contactForm.querySelector('.form-status');

  contactForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!(submitButton instanceof HTMLButtonElement)
      || !(submitLabel instanceof HTMLElement)
      || !(status instanceof HTMLElement)) {
      console.error('No se pudo inicializar el formulario de contacto.');
      return;
    }

    submitButton.disabled = true;
    submitLabel.textContent = 'Enviando...';
    status.textContent = '';
    status.classList.remove('is-error', 'is-success');

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(contactForm))),
      });
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error('El servidor devolvió una respuesta inválida. Inténtalo nuevamente.');
      }

      if (!response.ok) {
        throw new Error(result.message || 'No se pudo enviar tu consulta. Inténtalo nuevamente.');
      }

      contactForm.reset();
      status.textContent = result.message || 'Tu consulta fue enviada correctamente.';
      status.classList.add('is-success');
    } catch (error) {
      console.error('Error al enviar el formulario de contacto:', error);
      status.textContent = error instanceof Error
        ? error.message
        : 'No se pudo enviar tu consulta. Inténtalo nuevamente.';
      status.classList.add('is-error');
    } finally {
      submitButton.disabled = false;
      submitLabel.textContent = 'Enviar consulta por correo';
    }
  });
}
