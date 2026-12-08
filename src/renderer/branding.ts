import lottie from "lottie-web/build/player/lottie_light.min.js";
import animationData from "../assets/Logo.json";
import logoSvg from "../assets/Logo.svg";
import sidebarLogo from "../assets/Sidebar_Logo.svg";

const SIDEBAR_SELECTOR = '[data-testid="medal-logo-button"]';
const LOADING_SELECTOR = "#medal-logo-animated";
const LOADING_ATTRIBUTE = "data-chudal-lottie";
const STYLE_ID = "chudal-branding";

const sidebarBackground = `url("data:image/svg+xml,${encodeURIComponent(sidebarLogo)}")`;

const styles = `
${SIDEBAR_SELECTOR} {
    background-image: ${sidebarBackground};
    background-position: center;
    background-repeat: no-repeat;
    background-size: 76px 76px;
}
${SIDEBAR_SELECTOR} > * {
    visibility: hidden !important;
}
`;

const installStyles = (): void => {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = styles;
    (document.head ?? document.documentElement).append(style);
};

const mountLoadingLogo = (video: HTMLVideoElement): void => {
    if (video.dataset["chudalLottie"] === "true") return;
    const sibling = video.nextElementSibling;
    if (sibling?.hasAttribute(LOADING_ATTRIBUTE)) {
        video.style.display = "none";
        return;
    }

    video.dataset["chudalLottie"] = "true";
    video.style.display = "none";

    const container = document.createElement("div");
    container.setAttribute(LOADING_ATTRIBUTE, "");
    container.setAttribute("role", "img");
    container.setAttribute("aria-label", "chudal");
    container.style.cssText = "width:175px;height:175px;flex:none;";
    video.insertAdjacentElement("afterend", container);

    const animation = lottie.loadAnimation({
        container,
        renderer: "svg",
        loop: true,
        autoplay: true,
        animationData,
    });

    let disposed = false;
    animation.addEventListener("enterFrame", () => {
        if (disposed || container.isConnected) return;
        disposed = true;
        animation.destroy();
    });
};

export const startBranding = (): void => {
    let frame = 0;

    const apply = (): void => {
        try {
            installStyles();
            const video =
                document.querySelector<HTMLVideoElement>(LOADING_SELECTOR);
            if (video) mountLoadingLogo(video);
        } catch (error) {
            console.warn("[chudal] branding failed", error);
        }
    };

    const schedule = (): void => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            apply();
        });
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", apply, { once: true });
    } else {
        apply();
    }

    const observer = new MutationObserver(schedule);
    if (document.documentElement) {
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
        });
    } else {
        document.addEventListener(
            "DOMContentLoaded",
            () =>
                observer.observe(document.documentElement, {
                    childList: true,
                    subtree: true,
                }),
            { once: true },
        );
    }
};
