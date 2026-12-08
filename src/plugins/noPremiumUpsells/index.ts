import { definePlugin } from "@shared/plugin";

const HIDDEN_ATTR = "data-chudal-premium-hidden";
const PAGE_CLASS = "chudal-no-premium-page";
const PREMIUM_ICON = '[data-shape="medal-premium"]';
const PREMIUM_IMAGE = 'img[src*="/premium/"]';

const STYLES = `
[${HIDDEN_ATTR}="true"] {
    display: none !important;
}

/* Buttons, links and context-menu items that carry a Premium badge. */
button:has(${PREMIUM_ICON}),
a:has(${PREMIUM_ICON}),
[role="menuitem"]:has(${PREMIUM_ICON}) {
    display: none !important;
}

/* Inline Premium badges next to settings labels and feature names. */
${PREMIUM_ICON} {
    display: none !important;
}

/* Left-nav Premium entry. */
[aria-disabled]:has(> .icon-container ${PREMIUM_ICON}) {
    display: none !important;
}

/* Premium page and its left-nav link (opt-in). */
html.${PAGE_CLASS} a[href*="/premium"] {
    display: none !important;
}

html.${PAGE_CLASS} [data-slot="tab-page"]:has(${PREMIUM_ICON}) {
    display: none !important;
}
`;

let observer: MutationObserver | undefined;
let raf: number | undefined;
let generation = 0;

const whenReady = (callback: () => void): void => {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", callback, { once: true });
    } else {
        callback();
    }
};

const markUpsellRow = (icon: Element): void => {
    // PremiumHorizontalRowBase renders the premium badge image inside a
    // rounded card. Hide the whole card, not just the badge.
    const card = icon.closest<HTMLElement>("div.rounded-lg");
    if (card) {
        card.setAttribute(HIDDEN_ATTR, "true");
        return;
    }

    // Medal's SettingRow wrapper is an anchored div with the flex/column/gap
    // utility classes. Hiding it removes the whole premium-gated setting.
    let row: HTMLElement | null = icon.parentElement;
    while (row && row !== document.body) {
        if (
            row.id &&
            row.classList.contains("flex") &&
            row.classList.contains("flex-col") &&
            row.classList.contains("gap-1")
        ) {
            row.setAttribute(HIDDEN_ATTR, "true");
            return;
        }
        row = row.parentElement;
    }
};

const markRows = (): void => {
    raf = undefined;
    for (const icon of document.querySelectorAll(`${PREMIUM_ICON}, ${PREMIUM_IMAGE}`)) {
        markUpsellRow(icon);
    }
};

const schedule = (): void => {
    if (raf !== undefined) return;
    raf = requestAnimationFrame(markRows);
};

export default definePlugin({
    name: "NoPremiumUpsells",
    description:
        "In works. Hides Medal Premium upsell rows, badges, buttons and menu items. Opt in to try it; placements can change between Medal updates.",
    category: "Experimental",
    enabledByDefault: false,
    options: {
        hidePremiumPage: {
            type: "boolean",
            label: "Hide Premium page",
            description: "Also hide the Premium page and its left-nav entry.",
            default: true
        }
    },
    styles: STYLES,
    start({ options }) {
        const current = ++generation;
        whenReady(() => {
            if (current !== generation) return;
            if (options.hidePremiumPage) {
                document.documentElement.classList.add(PAGE_CLASS);
            }
            markRows();
            observer = new MutationObserver(schedule);
            observer.observe(document.documentElement, { childList: true, subtree: true });
        });
    },
    stop() {
        generation++;
        observer?.disconnect();
        observer = undefined;
        if (raf !== undefined) {
            cancelAnimationFrame(raf);
            raf = undefined;
        }
        document.documentElement.classList.remove(PAGE_CLASS);
        for (const element of document.querySelectorAll<HTMLElement>(`[${HIDDEN_ATTR}="true"]`)) {
            element.removeAttribute(HIDDEN_ATTR);
        }
    }
});
