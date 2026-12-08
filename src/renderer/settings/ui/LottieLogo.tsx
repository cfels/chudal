import lottie from "lottie-web/build/player/lottie_light.min.js";
import animationData from "../../../assets/Logo.json";
import { medalUi } from "../../medal/components";

export const LottieLogo = () => {
    const { React } = medalUi();
    const container = React.useRef<HTMLDivElement | null>(null);

    React.useEffect(() => {
        const element = container.current;
        if (!element) return;
        const animation = lottie.loadAnimation({
            container: element,
            renderer: "svg",
            loop: true,
            autoplay: true,
            animationData,
        });
        return () => animation.destroy();
    }, []);

    return <div ref={container} className="size-40" role="img" aria-label="chudal" />;
};
