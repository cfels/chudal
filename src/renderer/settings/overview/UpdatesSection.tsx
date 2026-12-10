import type { UpdateInstallResult } from "@shared/ipc";
import { MOD_NAME } from "@shared/constants";
import { medalUi } from "../../medal/components";
import type { Children } from "../../medal/types";
import { useAsync } from "../hooks";

const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

const Row = ({
    label,
    children,
}: {
    readonly label: string;
    readonly children: Children;
}) => (
    <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-foreground-300">{label}</span>
        <span className="text-sm font-semibold text-foreground-0">
            {children}
        </span>
    </div>
);

export const UpdatesSection = () => {
    const { React, components, toast } = medalUi();
    const { Section, SectionTitle, Button, Badge, Description } = components;
    const [status, refreshStatus] = useAsync(
        () => chudalNative.update.status(),
        [],
    );
    const [check, refresh] = useAsync(() => chudalNative.update.check(), []);
    const [installing, setInstalling] = React.useState(false);
    const [result, setResult] = React.useState<UpdateInstallResult | null>(
        null,
    );

    const current =
        status.status === "ready"
            ? status.value.current
            : check.status === "ready"
              ? check.value.current
              : chudal_VERSION;
    const latest = check.status === "ready" ? check.value.latest : null;
    const available = check.status === "ready" && check.value.available;
    const restartNeeded =
        result?.updated === true || current !== chudal_VERSION;

    const install = async (): Promise<void> => {
        setInstalling(true);
        try {
            const outcome = await chudalNative.update.install();
            setResult(outcome);
            toast(
                outcome.updated
                    ? {
                          variant: "success",
                          title: `Updated to v${outcome.version}`,
                          description: "Restart Medal to finish applying it.",
                      }
                    : {
                          variant: "error",
                          title: "Could not install the update",
                          description: outcome.message ?? "Unknown error",
                      },
            );
            refreshStatus();
            refresh();
        } catch (error) {
            toast({
                variant: "error",
                title: "Could not install the update",
                description: errorMessage(error),
            });
        } finally {
            setInstalling(false);
        }
    };

    return (
        <Section header={<SectionTitle>Updates</SectionTitle>}>
            <div className="flex w-full flex-col gap-3">
                <Row label="Installed Version">
                    v{current}
                    {restartNeeded && (
                        <Badge variant="warning">restart to apply</Badge>
                    )}
                </Row>
                <Row label="Latest Version">
                    {check.status === "loading"
                        ? "Checking…"
                        : check.status === "error"
                          ? "Unavailable"
                          : latest
                            ? `v${latest}`
                            : "Up to date"}
                </Row>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="secondary"
                        size="md"
                        onClick={refresh}
                        disabled={check.status === "loading" || installing}
                    >
                        Check for updates
                    </Button>
                    <Button
                        variant="brand"
                        size="md"
                        onClick={() => void install()}
                        disabled={!available || installing}
                    >
                        {installing ? "Installing…" : "Install update"}
                    </Button>
                    {restartNeeded && (
                        <Button
                            variant="primary"
                            size="md"
                            onClick={() => void chudalNative.relaunch()}
                        >
                            Restart Medal
                        </Button>
                    )}
                </div>
                {check.status === "error" && (
                    <Description>{check.error}</Description>
                )}
            </div>
        </Section>
    );
};
