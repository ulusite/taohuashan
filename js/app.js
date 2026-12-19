const DOC_PATH = "static/taohuashan.docx";
const mobileQuery = window.matchMedia("(max-width: 800px)");

/* ---------- TOC extraction ---------- */
// Moves the doc's own TOC into the sidebar. Returns true if one was found.
function moveDocToc() {
    const doc = document.getElementById("doc");
    const tocBox = document.getElementById("toc-content");

    // TOC entries are links that point to in-document anchors
    const tocLinks = [...doc.querySelectorAll('a[href^="#"]')];
    if (!tocLinks.length) return false;

    // Find the paragraphs/list items that contain those links
    const blocks = new Set();
    tocLinks.forEach(a => {
        const block = a.closest("p, li");
        if (block) blocks.add(block);
    });

    // Move them into the sidebar, in order
    blocks.forEach(block => {
        // If the TOC is a list, move the whole list once
        const list = block.closest("ul, ol");
        if (list && !tocBox.contains(list) && list.parentElement === doc) {
            tocBox.appendChild(list);
        } else if (!list) {
            tocBox.appendChild(block);
        }
    });

    // Remove the "Table of Contents" title paragraph if it's left behind
    const first = doc.firstElementChild;
    if (first && /^(table of contents|contents|目錄)$/i.test(first.textContent.trim())) {
        first.remove();
    }
    return true;
}

function indentToc() {
    const doc = document.getElementById("doc");
    const tocBox = document.getElementById("toc-content");

    tocBox.querySelectorAll('a[href^="#"]').forEach(a => {
        const id = decodeURIComponent(a.getAttribute("href").slice(1));
        const target = doc.querySelector(`[id="${id}"]`);
        const heading = target && target.closest("h1, h2, h3, h4, h5, h6");
        if (!heading) return;
        const level = Number(heading.tagName[1]);
        if (level <= 2) return; // top-level headings (h2) are not indented
        const block = a.closest("p, li") || a;
        block.style.paddingLeft = (level - 2) * 1 + "rem";
    });
}

/* ---------- Mobile drawer ---------- */
function setOpen(open, returnFocus) {
    const toggle = document.getElementById("toc-toggle");
    const toc = document.getElementById("toc");
    const backdrop = document.getElementById("toc-backdrop");

    toc.classList.toggle("open", open);
    document.body.classList.toggle("toc-open", open);
    // keep keyboard and screen reader focus inside the drawer
    ["doc", "to-top"].forEach(id => {
        document.getElementById(id).inert = open;
    });
    document.querySelector("footer").inert = open;
    backdrop.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));

    if (open) {
        const first = toc.querySelector("a");
        if (first) first.focus({ preventScroll: true });
    } else if (returnFocus) {
        toggle.focus();
    }
}

// Runs once at startup, so it works no matter how the doc loads
function initTocToggle() {
    const toggle = document.getElementById("toc-toggle");
    const toc = document.getElementById("toc");
    const backdrop = document.getElementById("toc-backdrop");

    toggle.addEventListener("click", () =>
        setOpen(!toc.classList.contains("open"), true));
    backdrop.addEventListener("click", () => setOpen(false, true));

    // Close after choosing a section
    toc.addEventListener("click", e => {
        if (e.target.closest("a") && mobileQuery.matches) setOpen(false, false);
    });

    // Escape closes the drawer
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && toc.classList.contains("open")) setOpen(false, true);
    });

    // Reset if the window is resized to desktop width
    mobileQuery.addEventListener("change", () => setOpen(false, false));
}

/* ---------- Back to top ---------- */
let scroller = window;

function refreshScroller() {
    const page = document.getElementById("page");
    scroller = getComputedStyle(page).position === "absolute" ? page : window;
}

function initBackToTop() {
    const btn = document.getElementById("to-top");
    const page = document.getElementById("page");

    refreshScroller();   // initial value

    const update = () => {
        const y = scroller === window ? window.scrollY : scroller.scrollTop;
        btn.classList.toggle("show", y > 400);
    };

    // the scroller can change when the width crosses 800px
    mobileQuery.addEventListener("change", () => {
        refreshScroller();
        update();
    });

    window.addEventListener("scroll", update, { passive: true });
    page.addEventListener("scroll", update, { passive: true });
    update();

    btn.addEventListener("click", () => {
        btn.classList.add("pressed");
        clearTimeout(btn.pressTimer);
        // add visual feedback for the button press
        btn.pressTimer = setTimeout(() => btn.classList.remove("pressed"), 700);

        scroller.scrollTo({ top: 0 });

        const title = document.querySelector("#doc h1, #doc h2");
        if (title) {
            title.setAttribute("tabindex", "-1");
            title.focus({ preventScroll: true });
        }
    });
}

function setPageTitle() {
    const title = document.querySelector("#doc h1.doc-title, #doc h1");
    const text = title && title.textContent.trim();
    if (text) document.title = text;   // otherwise the <title> in index.html stays as the fallback
}

/* ---------- Load the document ---------- */
function onLoad() {
    const doc = document.getElementById("doc");
    const toc = document.getElementById("toc");
    const toggle = document.getElementById("toc-toggle");

    fetch(DOC_PATH)
        .then(res => {
            if (!res.ok) throw new Error(`Could not load ${DOC_PATH} (${res.status})`);
            return res.arrayBuffer();
        })
        .then(buf => mammoth.convertToHtml(
            { arrayBuffer: buf },
            {
                styleMap: [
                    "p[style-name='Title'] => h1.doc-title:fresh",
                    "p[style-name='Heading 1'] => h2:fresh",
                    "p[style-name='Heading 2'] => h3:fresh",
                    "p[style-name='Heading 3'] => h4:fresh"
                ]
            }
        ))
        .then(result => {
            doc.innerHTML = result.value;
            setPageTitle();

            if (moveDocToc()) {
                indentToc();
                toc.classList.remove("pending");   // show the sidebar and its "目錄" heading
                toggle.hidden = false;        // show the "目錄" button (mobile only via CSS)
            } else {
                toc.classList.add("no-toc");  // class, not inline style, so CSS stays in control
            }

            doc.classList.add("fade-in");
        })
        .catch(err => {
            doc.setAttribute("role", "alert");
            doc.textContent = "Error: " + err.message;
            toc.classList.add("no-toc");
        });
}

document.addEventListener("DOMContentLoaded", () => {
    document.querySelector("footer .year").textContent = new Date().getFullYear();
    initTocToggle();
    initBackToTop();
    onLoad();
});
