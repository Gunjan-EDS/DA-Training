// blocks/nav/nav.js

export default function decorate(block) {
  // Get the brand name (first div) and nav links (second div)
  const [brandDiv, linksDiv] = block.querySelectorAll(':scope > div > div');

  // Create the nav wrapper
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Main Navigation');

  // Brand section
  const brand = document.createElement('div');
  brand.classList.add('nav-brand');
  brand.appendChild(brandDiv);

  // Links section
  const links = document.createElement('div');
  links.classList.add('nav-links');
  links.appendChild(linksDiv);

  // Hamburger button for mobile
  const hamburger = document.createElement('button');
  hamburger.classList.add('nav-hamburger');
  hamburger.setAttribute('aria-label', 'Toggle navigation');
  hamburger.setAttribute('aria-expanded', 'false');
  hamburger.innerHTML = `
    <span></span>
    <span></span>
    <span></span>
  `;

  // Toggle mobile menu
  hamburger.addEventListener('click', () => {
    const isOpen = links.classList.toggle('nav-links--open');
    hamburger.setAttribute('aria-expanded', isOpen.toString());
    hamburger.classList.toggle('nav-hamburger--open', isOpen);
  });

  // Highlight active link
  const currentPath = window.location.pathname;
  linksDiv.querySelectorAll('a').forEach((link) => {
    if (link.getAttribute('href') === currentPath) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
  });

  // Close menu on outside click
  document.addEventListener('click', (e) => {
    if (!nav.contains(e.target)) {
      links.classList.remove('nav-links--open');
      hamburger.setAttribute('aria-expanded', 'false');
      hamburger.classList.remove('nav-hamburger--open');
    }
  });

  // Assemble nav
  nav.appendChild(brand);
  nav.appendChild(hamburger);
  nav.appendChild(links);

  block.textContent = '';
  block.appendChild(nav);
}
