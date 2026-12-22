// js/mammoth-worker.js

const STYLE_MAP = [
    "p[style-name='Title'] => h1.doc-title:fresh",
    // h1 is reserved for the doc title, so that there is only 1 h1 per page for accessibility and SEO
    "p[style-name='Heading 1'] => h2:fresh",
    "p[style-name='Heading 2'] => h3:fresh",
    "p[style-name='Heading 3'] => h4:fresh",
    "p[style-name='Heading 4'] => h5:fresh",
    "p[style-name='Heading 5'] => h6:fresh",
    "p[style-name='Heading 6'] => h6:fresh",
    "p[style-name='Subtitle'] => div.tight-group > p:fresh",
    /* repurpose google doc's built-in "Subtitle" style to mean
        a tight group of paragraphs that should be visually grouped
        together with no extra spacing between them. The tight group
        itself has normal spacing before and after it. */
];

importScripts('https://cdn.jsdelivr.net/npm/mammoth@1.13.1/mammoth.browser.min.js');

self.onmessage = async ({ data }) => {
    try {
        const result = await mammoth.convertToHtml(
            { arrayBuffer: data },
            { styleMap: STYLE_MAP }
        );
        self.postMessage({ ok: true, value: result.value, messages: result.messages });
    } catch (err) {
        self.postMessage({ ok: false, error: err.message || String(err) });
    }
};
