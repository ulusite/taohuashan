const DOC_PATH = "static/taohuashan.docx";
const mobileQuery = window.matchMedia("(max-width: 800px)");
let gloScroller;

/* ---------- TOC extraction ---------- */
const MIN_TOC_LINKS = 3;   // a run needs at least this many entries to count as a TOC

// A TOC entry is a paragraph or list item whose text is almost entirely an in-page link
function isTocEntry(el) {
    if (el.matches("ul, ol")) {
        const items = el.querySelectorAll("li");
        return items.length > 0 && [...items].every(isTocEntry);
    }
    if (!el.matches("p, li")) return false;

    const links = [...el.querySelectorAll('a[href^="#"]')];
    if (!links.length) return false;

    const linked = links.reduce((n, a) => n + a.textContent.trim().length, 0);

    // Text that isn't inside any in-page link
    const clone = el.cloneNode(true);
    clone.querySelectorAll('a[href^="#"]').forEach(a => a.remove());
    const rest = clone.textContent.replace(/[\s.·…\d]+/g, "");

    return linked > 0 && linked / (linked + rest.length) >= 0.8;
}

// Finds the first run of consecutive TOC entries; returns [start, end) or null
function findTocRun(children) {
    let i = 0;
    while (i < children.length) {
        if (!isTocEntry(children[i])) { i++; continue; }

        let j = i;
        while (j < children.length && isTocEntry(children[j])) j++;

        const linkCount = children.slice(i, j)
            .reduce((n, el) => n + el.querySelectorAll('a[href^="#"]').length, 0);
        if (linkCount >= MIN_TOC_LINKS) return [i, j];

        i = j;   // too short to be a TOC (probably a stray cross-reference), keep looking
    }
    return null;
}

// Moves the doc's own TOC into the sidebar. Returns true if one was found.
function moveDocToc() {
    const children = [...gloEls.doc.children];
    const run = findTocRun(children);
    if (!run) return false;
    const [start, end] = run;

    // Remove a "目錄" toc title paragraph sitting right before the TOC
    const before = children[start - 1];
    if (before && /^(table of contents|contents|目錄)$/i.test(before.textContent.trim())) {
        before.remove();
    }

    children.slice(start, end).forEach(el => gloEls.tocContent.appendChild(el));
    return true;
}

function normalizeToc() {
    const box = gloEls.tocContent;

    // Source already gave us a real list — leave it alone.
    if (box.querySelector("ul, ol")) return;

    const entries = [...box.children];
    if (!entries.length) return;

    const ul = document.createElement("ul");
    for (const el of entries) {
        const li = document.createElement("li");
        li.append(...el.childNodes);   // keep the <a>, drop the <p> wrapper
        ul.appendChild(li);
    }
    box.replaceChildren(ul);
}

function indentToc() {
    gloEls.tocContent.querySelectorAll('a[href^="#"]').forEach(a => {
        const id = decodeURIComponent(a.getAttribute("href").slice(1));
        const heading = headingFor(document.getElementById(id));
        if (!heading) return; // no heading ancestor → don't indent
        const level = Number(heading.tagName[1]);
        // toc entry level starts with h2, we want to indent from h3 onwards, so subtract 2 from the heading level
        if (level <= 2) return;
        const block = a.closest("p, li") || a;
        block.style.paddingLeft = (level - 2) * 1 + "rem";
    });
}

function headingFor(el) {
    return el?.closest("h1, h2, h3, h4, h5, h6") || null;
}

function focusHeadingFor(el) {
    if (!el) return;
    const heading = headingFor(el) || el;
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
    heading.addEventListener("blur", () => heading.removeAttribute("tabindex"), { once: true });
}

/* ---------- Mobile drawer ---------- */
function setOpen(open, returnFocus) {
    gloEls.toc.classList.toggle("open", open);
    document.body.classList.toggle("toc-open", open);
    // keep keyboard and screen reader focus inside the drawer
    gloEls.doc.inert = open;
    gloEls.toTop.inert = open;
    gloEls.footer.inert = open;
    gloEls.tocBackdrop.hidden = !open;
    gloEls.tocToggle.setAttribute("aria-expanded", String(open));

    if (open) {
        const first = gloEls.toc.querySelector("a");
        if (first) first.focus({ preventScroll: true });
    } else if (returnFocus) {
        gloEls.tocToggle.focus();
    }
}

// Runs once at startup, so it works no matter how the doc loads
function initTocToggle() {
    gloEls.tocToggle.addEventListener("click", () => setOpen(!gloEls.toc.classList.contains("open"), true));
    gloEls.tocBackdrop.addEventListener("click", () => setOpen(false, true));

    // Close after choosing a section and focus the heading, but only on mobile (desktop TOC is always visible)
    gloEls.toc.addEventListener("click", e => {
        const a = e.target.closest("a");
        if (!a || !mobileQuery.matches) return;
        setOpen(false, false);

        const id = decodeURIComponent(a.getAttribute("href").slice(1));
        const target = document.getElementById(id);
        focusHeadingFor(target ?? gloEls.tocToggle);
    });

    // Escape closes the drawer
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && gloEls.toc.classList.contains("open")) setOpen(false, true);
    });

    // Reset if the window is resized to desktop width
    mobileQuery.addEventListener("change", () => setOpen(false, false));
}

/* ---------- Back to top button ---------- */
function refreshScroller() {
    gloScroller = getComputedStyle(gloEls.page).position === "absolute" ? gloEls.page : window;
}

function initBackToTop() {
    refreshScroller();   // initial value

    const update = () => {
        const y = gloScroller === window ? window.scrollY : gloScroller.scrollTop;
        gloEls.toTop.classList.toggle("show", y > 400);
    };

    // the scroller can change when the width crosses 800px
    mobileQuery.addEventListener("change", () => {
        refreshScroller();
        update();
    });

    window.addEventListener("scroll", update, { passive: true });
    gloEls.page.addEventListener("scroll", update, { passive: true });
    update();

    gloEls.toTop.addEventListener("click", () => {
        gloEls.toTop.classList.add("pressed");
        clearTimeout(gloEls.toTop.pressTimer);
        // add visual feedback for the button press
        gloEls.toTop.pressTimer = setTimeout(() => gloEls.toTop.classList.remove("pressed"), 700);

        gloScroller.scrollTo({ top: 0 });
        // drop "#section" from the address bar without reloading or adding a history entry
        if (location.hash) {
            history.replaceState(null, "", location.pathname + location.search);
        }

        focusHeadingFor(gloEls.docTitle);
    });
}

function setPageTitle(title) {
    const text = title && title.textContent.trim();
    if (text) document.title = text;   // otherwise the <title> in index.html stays as the fallback
}

/* ---------- Load the document ---------- */
function onLoad() {
    const DOC_TITLE_SELECTOR = "h1.doc-title";

    fetch(DOC_PATH)
        .then(res => {
            if (!res.ok) throw new Error(`Could not load ${DOC_PATH} (${res.status})`);
            return res.arrayBuffer();
        })
        .then(buf => mammoth.convertToHtml(
            { arrayBuffer: buf },
            {
                styleMap: [
                    `p[style-name='Title'] => ${DOC_TITLE_SELECTOR}:fresh`,
                    // h1 is reserved for the doc title, so that there is only 1 h1 per page for accessibility and SEO
                    "p[style-name='Heading 1'] => h2:fresh",
                    "p[style-name='Heading 2'] => h3:fresh",
                    "p[style-name='Heading 3'] => h4:fresh",
                    "p[style-name='Heading 4'] => h5:fresh",
                    "p[style-name='Heading 5'] => h6:fresh",
                    "p[style-name='Heading 6'] => h6:fresh",
                    "p[style-name='Subtitle'] => div.tight-group > p:fresh"
                    /* repurpose google doc's built-in "Subtitle" style to mean
                       a tight group of paragraphs that should be visually grouped
                       together with no extra spacing between them. The tight group
                       itself has normal spacing before and after it. */
                ]
            }
        ))
        .then(result => {
            if (result.messages.length) {
                console.warn(`mammoth: ${result.messages.length} message(s)`);
                result.messages.forEach(m => console.warn(`  [${m.type}] ${m.message}`));
            }
            document.querySelector(".loading")?.remove(); // removeloader
            gloEls.doc.innerHTML = result.value;
            gloEls.docTitle = gloEls.doc.querySelector(`${DOC_TITLE_SELECTOR}`);
            setPageTitle(gloEls.docTitle);

            if (moveDocToc()) {
                normalizeToc();
                indentToc();
                gloEls.toc.classList.remove("pending");    // show the sidebar and its "目錄" heading
                gloEls.tocToggle.hidden = false;              // show the "目錄" button (mobile only via CSS)
            } else {
                gloEls.toc.classList.add("no-toc");        // class, not inline style, so CSS stays in control
            }

            gloEls.doc.classList.add("fade-in");
        })
        .catch(err => {
            gloEls.doc.setAttribute("role", "alert");
            gloEls.doc.textContent = "Error: " + err.message;
            gloEls.toc.classList.add("no-toc");
        });
}

/* module-level cache, filled once at startup */
const gloEls = {};

document.addEventListener("DOMContentLoaded", () => {
    Object.assign(gloEls, {
        page: document.getElementById("page"),
        toc: document.getElementById("toc"),
        tocContent: document.getElementById("toc-content"),
        tocToggle: document.getElementById("toc-toggle"),
        tocBackdrop: document.getElementById("toc-backdrop"),
        doc: document.getElementById("doc"),
        docTitle: null,
        toTop: document.getElementById("to-top"),
        footer: document.querySelector("footer"),
    });

    gloEls.footer.querySelector(".year").textContent = new Date().getFullYear();
    initTocToggle();
    initBackToTop();
    onLoad();
});