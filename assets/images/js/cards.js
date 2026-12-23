/* ==========================================================================
   cards.js — Tab Switching, Card Stagger, Modal System, Tilt
   Portfolio: Martin Nguyen
   ==========================================================================
   CHANGES FROM v1:
   - Cards now open a full modal on click instead of navigating directly
   - Modal shows: title, tag, description, YouTube embed, "Watch on YouTube"
   - If a card has no data-youtube, it falls back to opening data-link in new tab
   - Card tilt preserved
   ========================================================================== */

(function () {
  'use strict';


  /* ==================================================================
     1. TAB SWITCHING & CARD REVEAL (unchanged from v1)
  ================================================================== */

  function initTabs() {
    const tabBtns   = document.querySelectorAll('.tab-btn');
    const tabPanels = document.querySelectorAll('.tab-panel');
    if (!tabBtns.length) return;

    function revealCards(panel) {
      const cards = panel.querySelectorAll('.card-stagger');
      cards.forEach(function (card) {
        card.classList.add('no-transition');
        card.classList.remove('is-visible');
      });
      void panel.offsetWidth;
      cards.forEach(function (card, i) {
        card.classList.remove('no-transition');
        card.style.setProperty('--stagger', i);
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            card.classList.add('is-visible');
          });
        });
      });
    }

    function activateTab(targetId, animate) {
      tabBtns.forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.tab === targetId);
        btn.setAttribute('aria-selected', btn.dataset.tab === targetId ? 'true' : 'false');
      });
      tabPanels.forEach(function (panel) {
        const isTarget = panel.dataset.panel === targetId;
        panel.classList.toggle('active', isTarget);
        if (isTarget && animate) {
          revealCards(panel);
        } else if (isTarget && !animate) {
          panel.querySelectorAll('.card-stagger').forEach(function (card) {
            card.classList.add('no-transition', 'is-visible');
            requestAnimationFrame(function () { card.classList.remove('no-transition'); });
          });
        }
      });
    }

    tabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () { activateTab(btn.dataset.tab, true); });
    });

    const defaultBtn = document.querySelector('.tab-btn.active');
    if (defaultBtn) activateTab(defaultBtn.dataset.tab, false);

    window.portfolioActivateTab = activateTab;
  }


  /* ==================================================================
     2. HERO CTA BUTTON
  ================================================================== */

  function initCtaButton() {
    const ctaBtn = document.querySelector('.btn-cta[data-scroll-to]');
    if (!ctaBtn) return;
    ctaBtn.addEventListener('click', function (e) {
      e.preventDefault();
      const target = document.querySelector(ctaBtn.getAttribute('data-scroll-to'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(function () {
        const activeTab = document.querySelector('.tab-btn.active');
        if (activeTab && window.portfolioActivateTab) {
          window.portfolioActivateTab(activeTab.dataset.tab, true);
        }
      }, 350);
    });
  }


  /* ==================================================================
     3. MODAL SYSTEM
     ==================================================================
     Opens when a card is clicked.
     Card data attributes:
       data-modal-title         — heading shown in modal
       data-modal-tag           — category label badge
       data-modal-date          — year / date badge
       data-modal-role          — role in the spec table
       data-modal-platform      — platform in the spec table
       data-modal-overview      — paragraph in OVERVIEW section
       data-modal-contributions — pipe-separated (|) list of contributions
       data-youtube             — YouTube video ID (opens in new tab)
       data-ext-link            — external URL (Itch.io, Figma, etc.)
       data-ext-label           — button label for external link
       data-modal-thumb         — image URL for media preview
  ================================================================== */

  /* ---- Cached DOM references ---- */
  let modal          = null;
  let modalBox       = null;
  let mTitle         = null;
  let mTag           = null;
  let mDiscipline    = null;
  let mTeam          = null;
  let mDate          = null;
  let mRole          = null;
  let mPlatform      = null;
  let mOverview      = null;
  let mContributions = null;
  let mVideoWrap     = null;
  let mIframe        = null;
  let mMediaImg      = null;
  let mYtLink        = null;
  let mExtLink       = null;
  let mExtText       = null;
  let mClose         = null;
  let mDuration      = null;
  let mPrograms      = null;
  let mContribTitle  = null;
  let _origYtHTML    = '';
  let _origExtHTML   = '';

  function cacheModalRefs() {
    modal          = document.getElementById('card-modal');
    modalBox       = document.getElementById('modal-box');
    mTitle         = document.getElementById('modal-title');
    mTag           = document.getElementById('modal-tag');
    mDiscipline    = document.getElementById('modal-discipline');
    mTeam          = document.getElementById('modal-team');
    mDate          = document.getElementById('modal-date');
    mRole          = document.getElementById('modal-role');
    mPlatform      = document.getElementById('modal-platform');
    mOverview      = document.getElementById('modal-overview');
    mContributions = document.getElementById('modal-contributions');
    mContribTitle  = document.getElementById('modal-contributions-title');
    mVideoWrap     = document.getElementById('modal-video-wrap');
    mIframe        = document.getElementById('modal-iframe');
    mMediaImg      = document.getElementById('modal-media-img');
    mYtLink        = document.getElementById('modal-yt-link');
    mExtLink       = document.getElementById('modal-ext-link');
    mExtText       = document.getElementById('modal-ext-text');
    mClose         = document.getElementById('modal-close');
    mDuration      = document.getElementById('modal-duration');
    mPrograms      = document.getElementById('modal-programs');
    /* Save original button HTML so we can restore after Coming Soon */
    if (mYtLink)  _origYtHTML  = mYtLink.innerHTML;
    if (mExtLink) _origExtHTML = mExtLink.innerHTML;
  }

  /* Rich text: **word** = highlighted word. Everything is HTML-escaped first, so owner text can never inject markup. */
  function escHtml(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function linkUrl(u) {
    if (/^[^\s\/:@]+@[^\s\/@]+\.\w+$/.test(u)) return 'mailto:' + u;
    if (/^[\w-]+(\.[\w-]+)+([\/?#]|$)/.test(u)) return 'https://' + u;
    return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(u) ? u : '';
  }
  function richHtml(text, programNames) {   // **word** = highlighted, [words](address) = link
    return String(text).split(/(\*\*(?:(?!\*\*).)+\*\*|\[[^\[\]]+\]\((?:[^()\s]|\([^()\s]*\))+(?: same)?\))/).map(function (seg) {
      var m = /^\*\*(.+)\*\*$/.exec(seg);
      if (m) return '<span class="program-highlight">' + richHtml(m[1], []) + '</span>';
      m = /^\[([^\[\]]+)\]\((\S+?)( same)?\)$/.exec(seg);
      if (m) {
        var u = linkUrl(m[2]), label = richHtml(m[1], []);
        if (!u) return label;
        return '<a class="pp-link' + (m[3] ? '"' : ' pp-link--new" target="_blank" rel="noopener noreferrer"') + ' href="' + escHtml(u).replace(/"/g, '&quot;') + '">' + label + '</a>';
      }
      var html = escHtml(seg);
      (programNames || []).forEach(function (prog) {
        if (!prog) return;
        var re = new RegExp('(' + escHtml(prog).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
        html = html.replace(re, '<span class="program-highlight">$1</span>');
      });
      return html;
    }).join('');
  }

  /**
   * openModal - populate and show the modal with structured data from card.
   * @param {HTMLElement} card
   */
  function openModal(card) {
    if (!modal) return;

    const isComingSoon = card.classList.contains('card--coming-soon');

    const title        = card.dataset.modalTitle || card.querySelector('.card__title')?.textContent || 'Project Details';
    const tag          = card.dataset.modalTag || card.querySelector('.card__tag')?.textContent || '';
    const rawDate      = card.dataset.modalDate || card.querySelector('.card__date')?.textContent || '';
    const date         = rawDate.replace(/[\[\]]/g, '').replace(/^Date:\s*/i, '');
    const role         = card.dataset.modalRole || 'Game Designer & UI/UX';
    const platform     = card.dataset.modalPlatform || 'PC';
    const team         = card.dataset.modalTeam || '';
    const overview     = card.dataset.modalOverview || card.dataset.modalDesc || card.querySelector('.card__desc')?.textContent || '';
    const contribStr   = card.dataset.modalContributions || '';
    const duration     = card.dataset.modalDuration || '';
    const programs     = card.dataset.modalPrograms || '';
    const ytId         = card.dataset.youtube || '';
    const extUrl       = card.dataset.extLink || card.dataset.link || '';
    const extLabel     = card.dataset.extLabel || 'View Project ↗';

    /* Populate header text */
    if (mTitle) mTitle.textContent = title;
    if (mTag) {
      mTag.textContent = tag;
      mTag.style.display = tag ? 'inline-block' : 'none';
    }
    if (mDate) {
      mDate.textContent = date;
      mDate.style.display = date ? 'inline-block' : 'none';
    }

    /* Populate spec rows: ROLE, PLATFORM, GENRE, TEAM SIZE */
    if (mRole) mRole.textContent = role;
    if (mPlatform) mPlatform.textContent = platform;
    if (mDiscipline) mDiscipline.textContent = tag;
    if (mTeam) mTeam.textContent = team;
    if (mDuration) {
      mDuration.textContent = duration;
      mDuration.closest('.modal-spec-row').style.display = duration ? 'flex' : 'none';
    }
    if (mPrograms) {
      mPrograms.textContent = programs;
      mPrograms.closest('.modal-spec-row').style.display = programs ? 'flex' : 'none';
    }

    /* Populate OVERVIEW */
    if (mOverview) { mOverview.innerHTML = richHtml(overview, []).replace(/\n/g, '<br>'); }

    /* Dynamic section header: EXPERIENCE for skills, KEY CONTRIBUTIONS for projects */
    const isSkillCard = card.closest('#panel-skillset') !== null ||
                        (card.querySelector('.card__date')?.textContent || '').toLowerCase().includes('skill') ||
                        (card.dataset.modalTag || '').toLowerCase().includes('skill');
    if (mContribTitle) {
      mContribTitle.textContent = isSkillCard ? 'EXPERIENCE' : 'KEY CONTRIBUTIONS';
    }

    /* Populate KEY CONTRIBUTIONS / EXPERIENCE list — highlight program names */
    if (mContributions) {
      mContributions.innerHTML = '';
      const items = contribStr ? contribStr.split('|') : [];
      /* Build a list of program names to highlight from the programs data */
      const programNames = programs ? programs.split(',').map(function(p) { return p.trim(); }).filter(Boolean) : [];
      if (items.length > 0) {
        items.forEach(function (text) {
          const trimmed = text.trim();
          if (!trimmed) return;
          const li = document.createElement('li');
          let html = richHtml(trimmed, programNames);
          li.innerHTML = html;
          mContributions.appendChild(li);
        });
      } else {
        const li = document.createElement('li');
        li.textContent = 'Designed game systems, mechanics, and interactive user interfaces.';
        mContributions.appendChild(li);
      }
    }

    /* Handle Video / Media: Fully functional YouTube iframe embed (click to play, no autoplay) */
    const wantsImage = card.dataset.popupMedia === 'image';
    if (ytId && !wantsImage) {
      if (mIframe) {
        var src = 'https://www.youtube-nocookie.com/embed/' + ytId + '?autoplay=0&rel=0&modestbranding=1';
        if (mIframe.getAttribute('src') !== src) mIframe.src = src;   /* don't reload a video that is already showing */
        mIframe.style.display = 'block';
      }
      if (mMediaImg) {
        mMediaImg.style.display = 'none';
      }
      if (mYtLink) {
        mYtLink.href = 'https://www.youtube.com/watch?v=' + ytId;
        mYtLink.style.display = 'inline-flex';
      }
    } else {
      if (mIframe) {
        mIframe.src = '';
        mIframe.style.display = 'none';
      }
      if (mYtLink) {
        /* image mode keeps the "Watch on YouTube" button when a video is set */
        mYtLink.href = ytId ? 'https://www.youtube.com/watch?v=' + ytId : '#';
        mYtLink.style.display = ytId ? 'inline-flex' : 'none';
      }
      /* Fallback graphic image for projects without YouTube videos */
      if (mMediaImg) {
        let thumbSrc = (!isComingSoon && wantsImage && card.dataset.popupImage) || card.dataset.modalThumb;
        if (!thumbSrc) {
          const cardImg = card.querySelector('.card__thumb-img');
          if (cardImg) thumbSrc = cardImg.getAttribute('src');
        }
        if (thumbSrc) {
          mMediaImg.src = thumbSrc;
          mMediaImg.alt = title;
          mMediaImg.style.display = 'block';
          /* Apply blur for coming-soon cards */
          if (isComingSoon) {
            mMediaImg.style.filter = 'blur(10px) brightness(0.55)';
            mMediaImg.style.transform = 'scale(1.12)';
          } else {
            mMediaImg.style.filter = '';
            mMediaImg.style.transform = '';
          }
        } else {
          mMediaImg.style.display = 'none';
        }
      }
    }

    /* Add/remove Coming Soon badge overlay on the modal media area */

    if (mVideoWrap) {

      var existingBadge = mVideoWrap.querySelector('.modal-coming-soon-badge');

      if (existingBadge) existingBadge.remove();

      mVideoWrap.style.overflow = 'hidden';

      mVideoWrap.style.position = 'relative';



      if (isComingSoon) {

        var badge = document.createElement('span');

        badge.className = 'modal-coming-soon-badge';

        badge.textContent = 'Coming Soon';

        mVideoWrap.appendChild(badge);

      }

    }



    /* Handle external link button (Itch.io, Figma, Sketchfab, MuseScore, Thales, etc.) */
    /* If extUrl is just a redundant link to YouTube when ytId is already present, suppress duplicate button */
    if (mExtLink) {
      const isRedundantYt = card.dataset.split !== '1' && ytId && extUrl && (
        extUrl.includes('youtube.com') ||
        extUrl.includes('youtu.be') ||
        (extLabel && extLabel.toLowerCase().includes('youtube'))
      );
      if (extUrl && extUrl !== '#' && extUrl !== '' && !isRedundantYt) {
        mExtLink.href = extUrl;
        if (mExtText) {
          mExtText.textContent = extLabel;
        } else {
          mExtLink.textContent = extLabel;
        }
        mExtLink.style.display = 'inline-flex';
      } else {
        mExtLink.style.display = 'none';
      }
    }

    /* Extra buttons (2nd, 3rd...) + "Read more" page link — from data-buttons / data-detail */
    document.querySelectorAll('.modal-extra').forEach(function (n) { n.remove(); });
    if (mExtLink && !isComingSoon) {
      let btns = [];
      try { btns = JSON.parse(card.dataset.buttons || '[]').filter(function (b) { return b && (b.url || b.soon); }); } catch (e) {}
      mExtLink.removeAttribute('download');
      const firstReal = !!(btns[0] && btns[0].url && !btns[0].soon);
      if (firstReal && btns[0].type === 'download') mExtLink.setAttribute('download', '');
      let anchor = mExtLink;
      const addBtn = function (label, url, sameTab, download, disabled) {
        const a = mExtLink.cloneNode(true);
        a.removeAttribute('id'); a.classList.add('modal-extra');
        const t = a.querySelector('#modal-ext-text');
        if (t) { t.removeAttribute('id'); t.textContent = label; } else { a.textContent = label; }
        a.href = url; a.style.display = 'inline-flex'; a.style.opacity = ''; a.style.pointerEvents = '';
        if (sameTab) { a.removeAttribute('target'); } 
        if (download) a.setAttribute('download', ''); else a.removeAttribute('download');
        if (disabled) { a.href = '#'; a.onclick = function (e) { e.preventDefault(); }; a.style.opacity = '0.45'; a.style.pointerEvents = 'none'; a.style.cursor = 'default'; }
        anchor.after(a); anchor = a;
      };
      (firstReal ? btns.slice(1) : btns).forEach(function (b) { if (b.soon) addBtn((b.label || 'Link') + ' \u2014 Coming Soon', '#', false, false, true); else addBtn(b.label || 'Open', b.url, false, b.type === 'download'); });
      if (card.dataset.detail) addBtn('Read more \u2192', '/p/' + encodeURIComponent(card.dataset.detail), true, false);
    }

    /* For "Coming Soon" cards, show placeholder action buttons */
    if (isComingSoon) {
      if (mYtLink) {
        var ytSvg = mYtLink.querySelector('svg');
        mYtLink.href = '#';
        mYtLink.onclick = function(e) { e.preventDefault(); };
        mYtLink.style.display = 'inline-flex';
        mYtLink.style.opacity = '0.45';
        mYtLink.style.pointerEvents = 'none';
        mYtLink.style.cursor = 'default';
        if (ytSvg) mYtLink.innerHTML = ytSvg.outerHTML + ' Video \u2014 Coming Soon';
      }
      if (mExtLink) {
        var extSvg = mExtLink.querySelector('svg');
        mExtLink.href = '#';
        mExtLink.onclick = function(e) { e.preventDefault(); };
        mExtLink.style.display = 'inline-flex';
        mExtLink.style.opacity = '0.45';
        mExtLink.style.pointerEvents = 'none';
        mExtLink.style.cursor = 'default';
        if (mExtText) {
          mExtText.textContent = 'Download \u2014 Coming Soon';
        } else if (extSvg) {
          mExtLink.innerHTML = extSvg.outerHTML + ' Download \u2014 Coming Soon';
        }
      }
      /* Read more still works on Coming Soon cards (the page itself can show an "under construction" placeholder) */
      if (card.dataset.detail && mExtLink) {
        var rm = mExtLink.cloneNode(true); rm.removeAttribute('id'); rm.classList.add('modal-extra');
        var rt = rm.querySelector('#modal-ext-text'); if (rt) { rt.removeAttribute('id'); rt.textContent = 'Read more \u2192'; } else { rm.textContent = 'Read more \u2192'; }
        rm.href = '/p/' + encodeURIComponent(card.dataset.detail); rm.removeAttribute('target'); rm.removeAttribute('download');
        rm.style.display = 'inline-flex'; rm.style.opacity = ''; rm.style.pointerEvents = ''; rm.style.cursor = ''; rm.onclick = null;
        mExtLink.after(rm);
      }
    } else {
      /* Reset styles AND restore original button content for non-coming-soon cards */
      if (mYtLink) {
        mYtLink.style.opacity = '';
        mYtLink.style.pointerEvents = '';
        mYtLink.style.cursor = '';
        mYtLink.onclick = null;
        mYtLink.innerHTML = _origYtHTML;
      }
      if (mExtLink) {
        mExtLink.style.opacity = '';
        mExtLink.style.pointerEvents = '';
        mExtLink.style.cursor = '';
        mExtLink.onclick = null;
        mExtLink.innerHTML = _origExtHTML;
      }
    }

    /* YouTube marked "coming soon" by the owner: show the placeholder instead of the video */
    if (card.dataset.ytSoon === '1' && !isComingSoon && mYtLink) {
      var ySvg = mYtLink.querySelector('svg'); mYtLink.href = '#'; mYtLink.onclick = function (e) { e.preventDefault(); };
      mYtLink.style.display = 'inline-flex'; mYtLink.style.opacity = '0.45'; mYtLink.style.pointerEvents = 'none'; mYtLink.style.cursor = 'default';
      if (ySvg) mYtLink.innerHTML = ySvg.outerHTML + ' Video \u2014 Coming Soon';
    }

    /* Split mode: the red YouTube button comes only from the owner's button list, never from the video */
    if (card.dataset.split === '1' && mYtLink && !isComingSoon) {
      var yb = null; try { yb = JSON.parse(card.dataset.ytBtn || 'null'); } catch (e) {}
      mYtLink.onclick = null; mYtLink.style.opacity = ''; mYtLink.style.pointerEvents = ''; mYtLink.style.cursor = ''; mYtLink.innerHTML = _origYtHTML;
      if (!yb) mYtLink.style.display = 'none';
      else {
        var icon = mYtLink.querySelector('svg');
        mYtLink.style.display = 'inline-flex';
        mYtLink.innerHTML = icon ? icon.outerHTML : '';
        mYtLink.appendChild(document.createTextNode(' ' + (yb.label || 'Watch on YouTube') + (yb.soon ? ' \u2014 Coming Soon' : '')));
        mYtLink.href = yb.soon || !/^https?:\/\//i.test(yb.url) ? '#' : yb.url;
        if (yb.soon) { mYtLink.style.opacity = '0.45'; mYtLink.style.pointerEvents = 'none'; mYtLink.onclick = function (e) { e.preventDefault(); }; }
      }
    }

    /* Show modal */
    modal.classList.add('open');
    document.body.style.overflow = 'hidden'; /* Lock scroll */

    /* Focus the close button for keyboard users */
    requestAnimationFrame(function () {
      if (mClose) mClose.focus();
    });
  }

  /**
   * closeModal — hide the modal and stop video playback
   */
  function closeModal() {
    if (!modal) return;
    modal.classList.remove('open');
    document.body.style.overflow = '';
    /* Clear iframe src after fade-out to stop audio from playing in background */
    if (mIframe) {
      setTimeout(function () {
        mIframe.src = '';
      }, 250);
    }
  }

  function initModal() {
    cacheModalRefs();
    if (!modal) return;

    /* Close on × button */
    if (mClose) mClose.addEventListener('click', closeModal);

    /* Close on overlay click (clicking outside the box) */
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });

    /* Close on ESC key */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
    });
  }


  /* ==================================================================
     4. CARD CLICK → MODAL (replaces old direct-link behaviour)
  ================================================================== */

  function initCardClicks() {
    document.querySelectorAll('.card').forEach(function (card) {
      /* Keyboard accessibility */
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');

      function handleActivate() {
        const ytId    = card.dataset.youtube;
        const hasDesc = card.dataset.modalTitle;

        if (ytId || hasDesc) {
          /* Open modal */
          openModal(card);
        } else {
          /* Fallback: open the data-link in a new tab */
          const url = card.dataset.link;
          if (url && url !== '#') {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
        }
      }

      card.addEventListener('click', handleActivate);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleActivate();
        }
      });
    });
  }


  /* ==================================================================
     5. MOUSE-TRACKING CARD TILT (preserved from v1)
  ================================================================== */

  function initCardTilt() {
    const MAX_TILT = 6;
    document.querySelectorAll('.card').forEach(function (card) {
      card.addEventListener('mousemove', function (e) {
        const rect  = card.getBoundingClientRect();
        const normX = (e.clientX - rect.left)  / rect.width  - 0.5;
        const normY = (e.clientY - rect.top)   / rect.height - 0.5;
        const tiltX = normY * MAX_TILT * -1;
        const tiltY = normX * MAX_TILT;
        card.style.transform =
          `translateY(-4px) scale(1.01) perspective(600px) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
      });
      card.addEventListener('mouseleave', function () {
        card.style.transform = '';
      });
    });
  }


  /* ==================================================================
     INIT
  ================================================================== */

  /* Re-binds tabs/cards after the content loader (or edit mode) re-renders them. */
  function reinit() {
    initTabs();
    initCardClicks();
    initCardTilt();
  }
  window.PortfolioCards = { reinit: reinit, openModal: openModal, closeModal: closeModal };

  document.addEventListener('DOMContentLoaded', function () {
    /* Wait for content-loader.js (falls back to static HTML on any failure). */
    Promise.resolve(window.__portfolioReady).catch(function () {}).then(function () {
      initTabs();
      initCtaButton();
      initModal();
      initCardClicks();
      initCardTilt();
      /* Deep link from "Read more" pages: /?open=<card id> opens that card's popup */
      var want = sessionStorage.getItem('pf-editing') ? null : new URLSearchParams(location.search).get('open');   // not while editing
      var target = want && Array.prototype.find.call(document.querySelectorAll('.card[data-card-id]'), function (c) { return c.dataset.cardId === want; });
      if (target) {
        var panel = target.closest('.tab-panel');
        if (panel && window.portfolioActivateTab) window.portfolioActivateTab(panel.dataset.panel, false);
        openModal(target);
      }
    });
  });

}());
