import type { ComponentProps } from "react";
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

const navigation = createNavigation(routing);

export const { redirect, usePathname, useRouter, getPathname } = navigation;

/** As telas abrem por cima da home: ela fica rolada onde estava. */
export function Link(props: ComponentProps<typeof navigation.Link>) {
  return <navigation.Link scroll={false} {...props} />;
}
