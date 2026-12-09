import { medalUi } from "../../medal/components";
import type { Children, MedalNode } from "../../medal/types";

interface TabPageProps {
  readonly icon: string | MedalNode;
  readonly title: string;
  readonly description: string;
  readonly children?: Children;
}

export const TabPage = ({
  icon,
  title,
  description,
  children,
}: TabPageProps) => {
  const { Page, Header, Icon } = medalUi().components;
  const iconNode =
    typeof icon === "string" ? (
      <Icon shape={icon} size={64} className="text-foreground-500" />
    ) : (
      icon
    );
  return (
    <Page>
      <Header icon={iconNode} title={title} description={description} />
      {children}
    </Page>
  );
};
