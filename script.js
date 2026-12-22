// FREYR DIGITALS — site interactions
const menuButton = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");

menuButton?.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(isOpen));
  menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
});

navLinks?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuButton?.setAttribute("aria-expanded", "false");
    menuButton?.setAttribute("aria-label", "Open navigation");
  });
});

// Portfolio category filters
const filterButtons = document.querySelectorAll(".filter");
const projects = document.querySelectorAll(".project");

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const filter = button.dataset.filter;
    filterButtons.forEach((item) => item.classList.toggle("active", item === button));
    projects.forEach((project) => {
      project.hidden = filter !== "all" && project.dataset.category !== filter;
    });
  });
});

// Reveal elements as they enter the viewport
const revealItems = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        currentObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealItems.forEach((item) => observer.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("visible"));
}

// Update footer year
document.querySelector("#year").textContent = new Date().getFullYear();

// Contact form: opens a pre-filled email. Replace the address below before publishing.
const CONTACT_EMAIL = "YOUR_EMAIL@example.com";
document.querySelector("#contact-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const name = form.get("name")?.toString().trim();
  const business = form.get("business")?.toString().trim() || "Not provided";
  const service = form.get("service")?.toString().trim();
  const message = form.get("message")?.toString().trim();

  if (!name || !service || !message) {
    alert("Please complete your name, service and project details.");
    return;
  }

  if (CONTACT_EMAIL === "YOUR_EMAIL@example.com") {
    alert("The contact form is ready, but the studio email has not been configured yet. Open script.js and replace YOUR_EMAIL@example.com with your real email address.");
    return;
  }

  const subject = encodeURIComponent(`New project enquiry — ${business}`);
  const body = encodeURIComponent(
    `Name: ${name}\nBusiness: ${business}\nService: ${service}\n\nProject details:\n${message}`
  );
  window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
});
