/**
 * VANTERRA — Integrated Facility Services
 * Vanilla JavaScript Interactions & Functional Modules
 */
(function () {
  'use strict';

  document.documentElement.classList.add('js-enabled');

  const header = document.getElementById('siteHeader');
  const scrollProgress = document.getElementById('scrollProgress');
  const navToggle = document.getElementById('navToggle');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const backToTop = document.getElementById('backToTop');
  const heroSection = document.querySelector('.hero-cinema');

  if (heroSection) {
    requestAnimationFrame(function () {
      heroSection.classList.add('is-loaded');
    });
  }

  /**
   * 1. Sticky Header Scroll State, Progress Hairline & Back-to-Top Visibility
   */
  function handleScroll() {
    const scrollY = window.scrollY || window.pageYOffset;

    if (header) {
      header.classList.toggle('is-scrolled', scrollY > 28);
    }

    if (scrollProgress) {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollY / docHeight) * 100)) : 0;
      scrollProgress.style.width = pct.toFixed(2) + '%';
    }

    if (backToTop) {
      backToTop.classList.toggle('is-visible', scrollY > 420);
    }
  }

  window.addEventListener('scroll', handleScroll, { passive: true });
  handleScroll();

  /**
   * 2. Mobile Navigation Drawer
   */
  function setDrawerState(open) {
    if (!navToggle || !mobileDrawer) return;
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    mobileDrawer.classList.toggle('is-open', open);
    mobileDrawer.setAttribute('aria-hidden', String(!open));
    document.body.style.overflow = open ? 'hidden' : '';
  }

  if (navToggle && mobileDrawer) {
    navToggle.addEventListener('click', function () {
      const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
      setDrawerState(!isOpen);
    });

    mobileDrawer.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        setDrawerState(false);
      });
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && mobileDrawer.classList.contains('is-open')) {
        setDrawerState(false);
        navToggle.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 960 && mobileDrawer.classList.contains('is-open')) {
        setDrawerState(false);
      }
    });
  }

  /**
   * 3. Active Navigation Highlighting
   */
  (function syncActiveNav() {
    const rawPath = window.location.pathname.split('/').pop() || 'index.html';
    const currentPage = rawPath === '' ? 'index.html' : rawPath.toLowerCase();

    document.querySelectorAll('.nav-link, .mobile-nav-link').forEach(function (link) {
      const href = (link.getAttribute('href') || '').toLowerCase();
      if (href === currentPage) {
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
      }
    });
  })();

  /**
   * 4. Back to Top Smooth Scroll
   */
  if (backToTop) {
    backToTop.addEventListener('click', function () {
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion ? 'auto' : 'smooth'
      });
    });
  }

  /**
   * 5. Staggered Scroll Reveal Animations (IntersectionObserver)
   */
  (function initReveal() {
    const revealItems = document.querySelectorAll('[data-reveal]');
    if (!revealItems.length) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      revealItems.forEach(function (el) {
        el.classList.add('is-revealed');
      });
      return;
    }

    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.1,
        rootMargin: '0px 0px -24px 0px'
      }
    );

    revealItems.forEach(function (el) {
      observer.observe(el);
    });
  })();

  /**
   * 6. Homepage Interactive Sector Explorer
   */
  (function initSectorExplorer() {
    const tabBtns = document.querySelectorAll('[data-sector-tab]');
    const panels = document.querySelectorAll('[data-sector-panel]');
    if (!tabBtns.length || !panels.length) return;

    tabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const target = btn.getAttribute('data-sector-tab');
        tabBtns.forEach(function (b) {
          const active = b.getAttribute('data-sector-tab') === target;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        panels.forEach(function (p) {
          p.classList.toggle('is-active', p.getAttribute('data-sector-panel') === target);
        });
      });
    });
  })();

  /**
   * 7. Homepage Interactive 4-Step Delivery Methodology Stepper
   */
  (function initProcessStepper() {
    const stepCards = document.querySelectorAll('[data-process-step]');
    const detailBar = document.getElementById('processDetailBar');
    if (!stepCards.length || !detailBar) return;

    const stepDetails = {
      '01': 'Site Assessment & Operational Audit: Comprehensive walkthrough of property footprint, existing technical assets, statutory fire/safety compliance posture, and daily manpower density before structuring a deployment plan.',
      '02': 'Custom Workforce & SOP Mobilisation: Background-verified staffing, site-specific standard operating procedures, shift rosters, and safety induction aligned to residential, corporate, industrial, or institutional protocols.',
      '03': 'Integrated Execution Under One Roof: Unified supervision spanning security, housekeeping, MEP/HVAC maintenance, fire readiness, and civil works through a single coordinated accountability structure.',
      '04': 'Preventive Governance & Continuous Review: Scheduled inspections, preventive maintenance logs, SLA compliance reviews, and responsive escalation paths protecting asset lifespan and occupant safety.'
    };

    stepCards.forEach(function (card) {
      card.addEventListener('click', function () {
        const stepId = card.getAttribute('data-process-step');
        stepCards.forEach(function (c) {
          const active = c.getAttribute('data-process-step') === stepId;
          c.classList.toggle('is-active', active);
          c.setAttribute('aria-pressed', String(active));
        });
        if (stepDetails[stepId]) {
          detailBar.textContent = stepDetails[stepId];
        }
      });
    });
  })();

  /**
   * 8. About Page Sticky Chapter Scroll-Spy
   */
  (function initAboutScrollSpy() {
    const railLinks = document.querySelectorAll('.about-rail-link');
    const chapters = document.querySelectorAll('.about-chapter');
    if (!railLinks.length || !chapters.length || !('IntersectionObserver' in window)) return;

    const spy = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            railLinks.forEach(function (link) {
              link.classList.toggle('is-active', link.getAttribute('href') === '#' + id);
            });
          }
        });
      },
      { rootMargin: '-25% 0px -60% 0px' }
    );

    chapters.forEach(function (sec) {
      spy.observe(sec);
    });
  })();

  /**
   * 9. Services Page Live Category Filter & Keyword Search
   */
  (function initServicesFilter() {
    const filterButtons = document.querySelectorAll('[data-service-filter]');
    const searchInput = document.getElementById('serviceSearchInput');
    const serviceSections = document.querySelectorAll('[data-service-category]');
    const emptyState = document.getElementById('servicesEmptyState');
    const resetBtn = document.getElementById('resetServiceFilters');

    if (!serviceSections.length) return;

    let activeGroup = 'all';

    function applyFilter() {
      const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
      let visibleCount = 0;

      serviceSections.forEach(function (sec) {
        const group = sec.getAttribute('data-service-category') || '';
        const text = sec.textContent.toLowerCase();
        const matchesGroup = activeGroup === 'all' || group.indexOf(activeGroup) !== -1;
        const matchesSearch = !query || text.indexOf(query) !== -1;
        const show = matchesGroup && matchesSearch;

        sec.classList.toggle('is-hidden', !show);
        if (show) visibleCount += 1;
      });

      if (emptyState) {
        emptyState.classList.toggle('is-visible', visibleCount === 0);
      }
    }

    filterButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeGroup = btn.getAttribute('data-service-filter') || 'all';
        filterButtons.forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        applyFilter();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', applyFilter);
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        activeGroup = 'all';
        if (searchInput) searchInput.value = '';
        filterButtons.forEach(function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-service-filter') === 'all');
        });
        applyFilter();
      });
    }
  })();

  /**
   * 10. FAQ Accordion
   */
  (function initFaqAccordion() {
    const triggers = document.querySelectorAll('.faq-trigger');
    if (!triggers.length) return;

    triggers.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const isExpanded = btn.getAttribute('aria-expanded') === 'true';
        const panelId = btn.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;

        btn.setAttribute('aria-expanded', String(!isExpanded));
        if (panel) {
          panel.classList.toggle('is-open', !isExpanded);
        }
      });
    });
  })();

  /**
   * 11. Contact Page: Google Sheets (Apps Script) Lead Integration + Validation
   */
  const GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzafaAFzUTKpmZJ1bVF5dbaDAQ1zCZ7XyOXwUVJMLvoDOFciKoAlPgUqbJUw0B2EKuHsw/exec';
  const TRUSTED_GAS_ORIGIN = /^https:\/\/([a-z0-9-]+\.)?(script\.google\.com|googleusercontent\.com)$/i;
  const SUBMISSION_TIMEOUT_MS = 15000;

  const MSG_LOADING = 'Submitting your enquiry...';
  const MSG_SUCCESS = 'Thank you! Your enquiry has been submitted successfully. Our team will get in touch with you.';
  const MSG_ERROR = 'Unable to submit your enquiry right now. Please try again.';

  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    const statusBox = document.getElementById('formStatus');
    const submitBtn = document.getElementById('submitEnquiryBtn');
    const submitFrame = document.getElementById('vanterraSubmitFrame');
    const submissionIdField = document.getElementById('submissionIdField');
    const clientOriginField = document.getElementById('clientOriginField');
    const websiteHoneypot = document.getElementById('websiteField');
    const serviceSelect = document.getElementById('serviceInterest');
    const messageInput = document.getElementById('enquiryMessage');
    const charCounter = document.getElementById('messageCharCounter');
    const sectorInput = document.getElementById('propertySector');
    const sectorPills = document.querySelectorAll('[data-sector-pill]');

    let isSubmitting = false;
    let activeSubmissionId = '';
    let activeFingerprint = '';
    let lastSubmittedFingerprint = '';
    let submissionTimer = null;

    // Pre-select service when arriving from ?service=...
    (function preselectFromUrl() {
      if (!serviceSelect) return;
      const params = new URLSearchParams(window.location.search);
      const requested = params.get('service');
      if (requested) {
        for (let i = 0; i < serviceSelect.options.length; i += 1) {
          if (serviceSelect.options[i].value === requested) {
            serviceSelect.selectedIndex = i;
            break;
          }
        }
      }
    })();

    // Property/Facility sector pills
    sectorPills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        const value = pill.getAttribute('data-sector-pill') || '';
        sectorPills.forEach(function (p) {
          const selected = p === pill;
          p.classList.toggle('is-selected', selected);
          p.setAttribute('aria-pressed', String(selected));
        });
        if (sectorInput) {
          sectorInput.value = value;
        }
      });
    });

    // Live character counter on message field
    function updateCharCounter() {
      if (messageInput && charCounter) {
        charCounter.textContent = messageInput.value.length + ' / 1000 characters';
      }
    }

    if (messageInput && charCounter) {
      messageInput.addEventListener('input', updateCharCounter);
      updateCharCounter();
    }

    const fields = [
      {
        id: 'fullName',
        validate: function (val) {
          return val.trim().length >= 2 ? '' : 'Please enter your full name.';
        }
      },
      {
        id: 'companyName',
        validate: function (val) {
          return val.trim().length >= 2 ? '' : 'Please enter your company or organisation name.';
        }
      },
      {
        id: 'emailAddress',
        validate: function (val) {
          const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
          return emailPattern.test(val.trim()) ? '' : 'Please enter a valid email address.';
        }
      },
      {
        id: 'phoneNumber',
        validate: function (val) {
          const digits = val.replace(/[\s\-+()]/g, '');
          return /^\d{7,15}$/.test(digits) ? '' : 'Please enter a valid phone number.';
        }
      },
      {
        id: 'serviceInterest',
        validate: function (val) {
          return val.trim() !== '' ? '' : 'Please select a service category.';
        }
      },
      {
        id: 'enquiryMessage',
        validate: function (val) {
          return val.trim().length >= 10 ? '' : 'Please enter your enquiry details (at least 10 characters).';
        }
      }
    ];

    function setFieldError(input, message) {
      const errorEl = document.getElementById(input.id + 'Error');
      const hasError = Boolean(message);
      input.classList.toggle('is-invalid', hasError);
      input.setAttribute('aria-invalid', String(hasError));
      if (errorEl) {
        errorEl.textContent = message;
      }
    }

    function showStatus(variant, text) {
      if (!statusBox) return;
      statusBox.className = 'form-status is-visible form-status--' + variant;
      statusBox.textContent = text;
    }

    function setSubmittingState(submitting) {
      isSubmitting = submitting;
      if (submitBtn) {
        submitBtn.disabled = submitting;
        submitBtn.textContent = submitting ? MSG_LOADING : 'Submit Enquiry';
      }
    }

    function finishSubmission(ok, messageText) {
      if (submissionTimer) {
        clearTimeout(submissionTimer);
        submissionTimer = null;
      }
      setSubmittingState(false);

      if (ok) {
        lastSubmittedFingerprint = activeFingerprint;
        showStatus('success', messageText || MSG_SUCCESS);
        contactForm.reset();
        sectorPills.forEach(function (p) {
          p.classList.remove('is-selected');
          p.setAttribute('aria-pressed', 'false');
        });
        if (sectorInput) {
          sectorInput.value = '';
        }
        updateCharCounter();
      } else {
        showStatus('error', messageText || MSG_ERROR);
      }
      activeSubmissionId = '';
    }

    function isEndpointConfigured(url) {
      return (
        typeof url === 'string' &&
        /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/i.test(url.trim())
      );
    }

    function createSubmissionId() {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
      return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    }

    fields.forEach(function (field) {
      const input = document.getElementById(field.id);
      if (!input) return;

      input.addEventListener('blur', function () {
        setFieldError(input, field.validate(input.value));
      });

      input.addEventListener('input', function () {
        if (input.classList.contains('is-invalid')) {
          setFieldError(input, field.validate(input.value));
        }
      });
    });

    // Listen for verified postMessage confirmation from Google Apps Script iframe
    window.addEventListener('message', function (event) {
      if (!isSubmitting || !activeSubmissionId) return;
      if (!submitFrame || event.source !== submitFrame.contentWindow) return;
      if (!TRUSTED_GAS_ORIGIN.test(event.origin)) return;

      const data = event.data;
      if (!data || data.type !== 'VANTERRA_LEAD_RESPONSE') return;
      if (data.submissionId !== activeSubmissionId) return;

      finishSubmission(Boolean(data.ok), data.ok ? MSG_SUCCESS : MSG_ERROR);
    });

    contactForm.addEventListener('submit', function (event) {
      event.preventDefault();

      // Prevent duplicate submission while a request is already in flight
      if (isSubmitting) return;

      let firstInvalidInput = null;
      let isFormValid = true;

      fields.forEach(function (field) {
        const input = document.getElementById(field.id);
        if (!input) return;
        const errorMessage = field.validate(input.value);
        setFieldError(input, errorMessage);
        if (errorMessage && !firstInvalidInput) {
          firstInvalidInput = input;
          isFormValid = false;
        }
      });

      if (!isFormValid) {
        showStatus('error', 'Please review and complete all required fields highlighted above before submitting.');
        if (firstInvalidInput) {
          firstInvalidInput.focus();
        }
        return;
      }

      // Honeypot check
      if (websiteHoneypot && websiteHoneypot.value.trim() !== '') {
        showStatus('error', MSG_ERROR);
        return;
      }

      // Duplicate payload guard within current session
      const fullName = document.getElementById('fullName').value.trim();
      const companyName = document.getElementById('companyName').value.trim();
      const emailAddress = document.getElementById('emailAddress').value.trim().toLowerCase();
      const phoneNumber = document.getElementById('phoneNumber').value.trim();
      const serviceVal = serviceSelect ? serviceSelect.value : '';
      const sectorVal = sectorInput ? sectorInput.value : '';
      const msgVal = messageInput ? messageInput.value.trim() : '';

      const fingerprint = [
        fullName,
        companyName,
        emailAddress,
        phoneNumber,
        serviceVal,
        sectorVal,
        msgVal
      ].join('|');

      if (lastSubmittedFingerprint && fingerprint === lastSubmittedFingerprint) {
        showStatus('error', 'This enquiry has already been submitted. Please update your details before submitting again.');
        return;
      }

      // Require valid configured Google Apps Script Web App URL (no fake success)
      if (!isEndpointConfigured(GOOGLE_APPS_SCRIPT_URL) || !submitFrame) {
        console.warn('Google Apps Script Web App URL is not configured in js/main.js (GOOGLE_APPS_SCRIPT_URL).');
        showStatus('error', MSG_ERROR);
        return;
      }

      activeSubmissionId = createSubmissionId();
      activeFingerprint = fingerprint;

      if (submissionIdField) {
        submissionIdField.value = activeSubmissionId;
      }
      if (clientOriginField) {
        clientOriginField.value = window.location.origin || '';
      }

      contactForm.setAttribute('action', GOOGLE_APPS_SCRIPT_URL.trim());
      contactForm.setAttribute('method', 'POST');
      contactForm.setAttribute('target', 'vanterraSubmitFrame');

      setSubmittingState(true);
      showStatus('loading', MSG_LOADING);

      submissionTimer = setTimeout(function () {
        if (isSubmitting) {
          finishSubmission(false, MSG_ERROR);
        }
      }, SUBMISSION_TIMEOUT_MS);

      HTMLFormElement.prototype.submit.call(contactForm);
    });
  }
})();
