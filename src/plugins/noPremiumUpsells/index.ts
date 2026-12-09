import { definePlugin } from "@shared/plugin";

const HIDDEN_ATTR = "data-chudal-premium-hidden";
const PAGE_CLASS = "chudal-no-premium-page";
const PREMIUM_ICON = '[data-shape="medal-premium"]';
const PREMIUM_IMAGE = 'img[src*="/premium/"]';
const PREMIUM_BOX =
    'div[class*="rounded-lg"][class*="border-stroke-0/16"][class*="bg-neutral-0/4"]';
const PREMIUM_BOX_LIKE = `button[class*="rounded-lg"][class*="border-stroke-0/16"][class*="bg-neutral-0/4"], a[class*="rounded-lg"][class*="border-stroke-0/16"][class*="bg-neutral-0/4"]`;

const STYLES = `
[${HIDDEN_ATTR}="true"] {
    display: none !important;
}

/* Premium CTA buttons, links and context-menu items. */
button:has(${PREMIUM_ICON}),
button:has(${PREMIUM_IMAGE}),
a:has(${PREMIUM_ICON}),
a:has(${PREMIUM_IMAGE}),
[role="menuitem"]:has(${PREMIUM_ICON}),
[role="menuitem"]:has(${PREMIUM_IMAGE}) {
    display: none !important;
}

/* Inline Premium badges next to settings labels and feature names. Keep the
   left-nav icon intact so the opt-in nav toggle can be turned back off. */
${PREMIUM_ICON}:not(.icon-container *) {
    display: none !important;
}

/* Premium radio/checkbox option labels. */
label:has(${PREMIUM_ICON}),
label:has(${PREMIUM_IMAGE}) {
    display: none !important;
}

/* Left-nav Premium entry (opt-in). */
html.${PAGE_CLASS} [aria-disabled]:has(> .icon-container ${PREMIUM_ICON}) {
    display: none !important;
}

/* PremiumHorizontalRowBase and other premium upsell cards. */
${PREMIUM_BOX}:has(${PREMIUM_IMAGE}),
${PREMIUM_BOX}:has(${PREMIUM_ICON}),
${PREMIUM_BOX_LIKE}:has(${PREMIUM_IMAGE}),
${PREMIUM_BOX_LIKE}:has(${PREMIUM_ICON}) {
    display: none !important;
}

/* Premium page and its left-nav link (opt-in). */
html.${PAGE_CLASS} a[href*="/premium"] {
    display: none !important;
}

html.${PAGE_CLASS} [data-testid="premium-page-container"] {
    display: none !important;
}
`;

let observer: MutationObserver | undefined;
let timer: number | undefined;
let generation = 0;

const whenReady = (callback: () => void): void => {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", callback, { once: true });
    } else {
        callback();
    }
};

const hide = (element: Element | null | undefined): boolean => {
    if (!element) return false;
    element.setAttribute(HIDDEN_ATTR, "true");
    return true;
};

const markUpsellRow = (icon: Element): void => {
    // The left-nav Premium entry is handled by CSS. Skip it here so we never
    // mark the navigation container itself.
    if (icon.closest(".icon-container")) return;

    // PremiumHorizontalRowBase / premium CTA card.
    if (hide(icon.closest(`${PREMIUM_BOX}, ${PREMIUM_BOX_LIKE}`))) return;

    // Premium radio/checkbox option (for example Medal Cloud link expiry).
    // Hide the whole option row so an unlabeled control is not left behind.
    const label = icon.closest("label");
    if (label) {
        const wrapper = label.parentElement;
        hide(
            wrapper?.matches('div[class*="items-start"][class*="gap-3"]')
                ? wrapper
                : label,
        );
        return;
    }

    // Medal's SettingRow wrapper: <div id="..." class="flex flex-col gap-1">.
    // Mark the single setting, not the section that contains it.
    if (
        hide(
            icon.closest(
                'div[id][class*="flex"][class*="flex-col"][class*="gap-1"]',
            ),
        )
    )
        return;

    // Fallback for SettingRows without an id: mark the row wrapper, not the
    // section card around it.
    const row = icon.closest(
        'div[class*="flex"][class*="w-full"][class*="grow"][class*="items-center"][class*="justify-between"]',
    );
    hide(row?.parentElement);
};

const markRows = (): void => {
    timer = undefined;
    for (const icon of document.querySelectorAll(
        `${PREMIUM_ICON}, ${PREMIUM_IMAGE}`,
    )) {
        markUpsellRow(icon);
    }
};

const schedule = (): void => {
    if (timer !== undefined) return;
    // A timeout (rather than requestAnimationFrame) keeps working while Medal
    // is in the background or occluded.
    timer = window.setTimeout(markRows, 0);
};

export default definePlugin({
    name: "NoPremiumUpsells",
    description:
        "In works. Hides Medal Premium upsell rows, badges, buttons and menu items. Opt in to try it; placements can change between Medal updates.",
    category: "Experimental",
    enabledByDefault: true,
    options: {
        hidePremiumPage: {
            type: "boolean",
            label: "Hide Premium page",
            description: "Also hide the Premium page and its left-nav entry.",
            default: true,
        },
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
            observer.observe(document.documentElement, {
                childList: true,
                subtree: true,
            });
        });
    },
    stop() {
        generation++;
        observer?.disconnect();
        observer = undefined;
        if (timer !== undefined) {
            window.clearTimeout(timer);
            timer = undefined;
        }
        document.documentElement.classList.remove(PAGE_CLASS);
        for (const element of document.querySelectorAll<HTMLElement>(
            `[${HIDDEN_ATTR}="true"]`,
        )) {
            element.removeAttribute(HIDDEN_ATTR);
        }
    },
});
