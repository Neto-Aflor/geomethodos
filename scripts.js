const hamburger = document.querySelector("#hamburger");
const header = document.querySelector(".site-header");
const mobileLayout = window.matchMedia("(max-width: 860px)");
const serviceSelect = document.querySelector("#servico");

const heroVideo = document.querySelector(".hero-video");
const heroVideoToggle = document.querySelector(".hero-video-toggle");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function syncHeroVideoToggle() {
  const playing = !heroVideo.paused && !heroVideo.ended;
  heroVideoToggle.hidden = reducedMotion.matches || !!heroVideo.error || heroVideo.readyState < HTMLMediaElement.HAVE_METADATA;
  heroVideoToggle.toggleAttribute("data-playing", playing);
  const label = playing ? "Pausar vídeo institucional" : "Reproduzir vídeo institucional";
  heroVideoToggle.setAttribute("aria-label", label);
  heroVideoToggle.title = label;
}

heroVideoToggle.addEventListener("click", () => {
  if (heroVideoToggle.hidden) return;
  if (heroVideo.paused || heroVideo.ended) {
    heroVideo.play().catch(syncHeroVideoToggle);
  } else {
    heroVideo.pause();
  }
});

for (const event of ["loadedmetadata", "play", "pause", "ended", "emptied", "error"]) {
  heroVideo.addEventListener(event, syncHeroVideoToggle);
}

function respectHeroMotionPreference() {
  if (reducedMotion.matches) heroVideo.pause();
  syncHeroVideoToggle();
}

reducedMotion.addEventListener("change", respectHeroMotionPreference);
respectHeroMotionPreference();

// O painel mobile institucional AFLOR reutiliza os destinos já definidos no header.
function buildMobileNav() {
  const nav = document.createElement("nav");
  nav.className = "mobile-nav";
  nav.id = "mobile-nav";
  nav.setAttribute("aria-label", "Menu mobile");

  for (const link of header.querySelectorAll("#menu-principal a")) {
    nav.appendChild(link.cloneNode(true));
  }
  const contact = header.querySelector(".header-contact").cloneNode(true);
  contact.className = "mobile-nav-cta";
  nav.appendChild(contact);

  header.insertAdjacentElement("afterend", nav);
  return nav;
}

const mobileNav = buildMobileNav();

function toggleMenu(forceClose = false) {
  const shouldOpen = !forceClose && !mobileNav.classList.contains("open");
  mobileNav.classList.toggle("open", shouldOpen);
  hamburger.classList.toggle("open", shouldOpen);
  hamburger.setAttribute("aria-expanded", String(shouldOpen));
  hamburger.setAttribute("aria-label", shouldOpen ? "Fechar menu" : "Abrir menu");
}

hamburger.addEventListener("click", () => toggleMenu());
mobileLayout.addEventListener("change", () => toggleMenu(true));
header.querySelector(".brand").addEventListener("click", () => {
  if (mobileLayout.matches) window.scrollTo(0, 0);
});

document.addEventListener("click", (event) => {
  if (!mobileNav.classList.contains("open") || hamburger.contains(event.target)) return;
  const link = event.target.closest(".mobile-nav a");
  if (mobileNav.contains(event.target) && !link) return;
  toggleMenu(true);

  const destination = link?.hash && document.getElementById(link.hash.slice(1));
  if (destination) {
    destination.setAttribute("tabindex", "-1");
    destination.focus({ preventScroll: true });
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mobileNav.classList.contains("open")) {
    toggleMenu(true);
    hamburger.focus();
  }
});

document.querySelectorAll(".service-card").forEach((card) => {
  card.addEventListener("click", () => {
    serviceSelect.value = card.dataset.service;
    serviceSelect.dispatchEvent(new Event("change", { bubbles: true }));
  });
});

const contactForm = document.querySelector("#formulario-contato");
const contactEndpoint = contactForm.dataset.endpoint;
const phone = contactForm.elements.telefone;
const email = contactForm.elements.email;

// Máscara progressiva, fixo e celular, conforme a LP Hidrosolo.
function formatPhoneLiteBR(value) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);

  if (digits.length <= 2) return digits;

  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  const firstSize = digits.length > 10 ? 5 : 4;
  const first = rest.slice(0, firstSize);
  const second = rest.slice(firstSize, firstSize + 4);

  return [ddd, first, second].filter(Boolean).join(" ");
}

function maskPhoneBR(value) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 11) {
    return "(" + digits.slice(0, 2) + ") " + digits.slice(2, 7) + "-" + digits.slice(7);
  }
  if (digits.length === 10) {
    return "(" + digits.slice(0, 2) + ") " + digits.slice(2, 6) + "-" + digits.slice(6);
  }
  return value;
}

phone.addEventListener("input", () => {
  const formatted = maskPhoneBR(formatPhoneLiteBR(phone.value));
  if (phone.value !== formatted) phone.value = formatted;
});

email.addEventListener("change", () => {
  email.value = email.value.replace(/\s/g, "");
});

if (contactEndpoint.startsWith("https://")) {
  const submitButton = contactForm.querySelector('button[type="submit"]');
  const status = document.querySelector("#status-formulario");
  const statusText = status.querySelector("span");
  const successIcon = status.querySelector("svg");
  const fieldsToValidate = Array.from(contactForm.elements).filter((field) => field.willValidate && field.name !== "website");
  const pending = new Map();
  const retryWindow = 29 * 60 * 1000;
  let sending = false;

  function setFeedback(state, message) {
    if (state) status.dataset.state = state;
    else delete status.dataset.state;
    successIcon.toggleAttribute("hidden", state !== "success");
    statusText.textContent = message;
  }

  function limparErroIdentificacao(campo) {
    campo.classList.remove("is-invalid");
    campo.removeAttribute("aria-invalid");
  }

  function marcarErroIdentificacao(campo) {
    campo.classList.add("is-invalid");
    campo.setAttribute("aria-invalid", "true");
  }

  function campoIdentificacaoEstaValido(campo) {
    const value = campo.value.trim();
    if (!campo.validity.valid || (campo.required && !value)) return false;
    if (campo === email) return !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    if (campo === phone) return [10, 11].includes(value.replace(/\D/g, "").length);
    return true;
  }

  function removerErroIdentificacaoCorrigido(event) {
    const campo = event.target;
    if (!campo.classList.contains("is-invalid") || !campoIdentificacaoEstaValido(campo)) return;
    limparErroIdentificacao(campo);
    if (!contactForm.querySelector(".is-invalid")) setFeedback("", "");
  }

  contactForm.addEventListener("input", removerErroIdentificacaoCorrigido);
  contactForm.addEventListener("change", removerErroIdentificacaoCorrigido);

  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending) return;

    email.value = email.value.replace(/\s/g, "");
    phone.value = maskPhoneBR(formatPhoneLiteBR(phone.value));
    fieldsToValidate.forEach(limparErroIdentificacao);
    const invalidos = fieldsToValidate.filter((field) => !campoIdentificacaoEstaValido(field));
    if (invalidos.length) {
      invalidos.forEach(marcarErroIdentificacao);
      const messages = [];
      if (invalidos.some((field) => field.required && !field.value.trim())) messages.push("Preencha todos os campos obrigatórios.");
      if (invalidos.includes(phone) && phone.value) messages.push("Informe um telefone ou WhatsApp com DDD e 10 ou 11 dígitos.");
      if (invalidos.includes(email)) messages.push("Informe um e-mail válido.");
      setFeedback("error", messages.join(" ") || invalidos[0].validationMessage);
      invalidos[0].focus();
      return;
    }

    sending = true;
    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    setFeedback("pending", "Enviando solicitação…");

    const fields = Object.fromEntries(new FormData(contactForm));
    const serialized = JSON.stringify(fields);

    try {
      const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized));
      const fingerprint = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
      let attempt = pending.get(fingerprint);
      if (!attempt) {
        attempt = { id: crypto.randomUUID(), started: Date.now(), duplicate: false };
        pending.set(fingerprint, attempt);
      }

      if (attempt.duplicate || Date.now() - attempt.started >= retryWindow) {
        setFeedback("error", "Para confirmar esta solicitação, fale com a equipe pelo WhatsApp.");
        return;
      }

      const response = await fetch(contactEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, request_id: attempt.id }),
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();

      if (response.status === 409 && result?.error === "duplicate_request") {
        attempt.duplicate = true;
        setFeedback("error", "O serviço de e-mail identificou um envio anterior. Para confirmar o recebimento, fale pelo WhatsApp.");
      } else if (response.status === 400 && result?.error === "invalid_fields") {
        pending.delete(fingerprint);
        setFeedback("error", "Revise os campos, incluindo telefone, UF e serviço, e tente novamente.");
      } else if (response.status === 429) {
        setFeedback("error", "Aguarde um minuto antes de tentar novamente. Seus dados continuam preenchidos.");
      } else if (response.status === 201 && result?.success === true) {
        pending.delete(fingerprint);
        if (JSON.stringify(Object.fromEntries(new FormData(contactForm))) === serialized) contactForm.reset();
        setFeedback("success", "Solicitação enviada com sucesso!");
      } else {
        throw new Error("submission_not_confirmed");
      }
    } catch {
      setFeedback("error", "Não foi possível confirmar o envio. Seus dados continuam preenchidos. Tente novamente com os mesmos dados.");
    } finally {
      sending = false;
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
    }
  });

  contactForm.noValidate = true;
  submitButton.disabled = false;
}

const privacyDialog = document.querySelector("#aviso-privacidade");
const privacyTitle = document.querySelector("#titulo-aviso-privacidade");
const privacyBody = privacyDialog.querySelector(".privacy-dialog-body");
const privacyPage = document.documentElement;
let privacyOpener;
let pressedOnPrivacyBackdrop = false;

document.querySelectorAll('a[aria-controls="aviso-privacidade"]').forEach((trigger) => {
  trigger.addEventListener("click", (event) => {
    event.preventDefault();
    if (privacyDialog.open) return;

    privacyOpener = { trigger, left: window.scrollX, top: window.scrollY };
    const scrollbarWidth = window.innerWidth - privacyPage.clientWidth;
    privacyDialog.showModal();
    privacyPage.style.setProperty("--privacy-scrollbar-width", `${scrollbarWidth}px`);
    privacyPage.classList.add("privacy-dialog-open");
    privacyBody.scrollTop = 0;
    privacyTitle.focus({ preventScroll: true });
  });
});

privacyDialog.querySelector(".privacy-dialog-close").addEventListener("click", () => privacyDialog.close());

privacyDialog.addEventListener("pointerdown", (event) => {
  pressedOnPrivacyBackdrop = event.target === privacyDialog;
});

privacyDialog.addEventListener("click", (event) => {
  if (pressedOnPrivacyBackdrop && event.target === privacyDialog) privacyDialog.close();
  pressedOnPrivacyBackdrop = false;
});

privacyDialog.addEventListener("close", () => {
  privacyPage.classList.remove("privacy-dialog-open");
  privacyPage.style.removeProperty("--privacy-scrollbar-width");
  pressedOnPrivacyBackdrop = false;
  if (privacyOpener) {
    privacyOpener.trigger.focus({ preventScroll: true });
    window.scrollTo({ left: privacyOpener.left, top: privacyOpener.top, behavior: "instant" });
  }
  privacyOpener = undefined;
});
