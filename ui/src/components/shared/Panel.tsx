// The page layout every screen uses: Page (the content column), PageHeader
// (the page's h1) and Panel (a bordered surface, optionally with a 40px
// header). Borders instead of shadows.
import { ReactNode, useId } from "react";
import Box from "@mui/material/Box";
import { SxProps, Theme } from "@mui/material/styles";

// Page is the content column: at most theme.shell.contentMaxWidth wide,
// centred in the space right of the sidebar.
export function Page({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={(theme) => ({
        maxWidth: theme.shell.contentMaxWidth,
        mx: "auto",
        px: 3.5,
        py: 3,
      })}
    >
      {children}
    </Box>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Box
      sx={(theme) => ({
        display: "flex",
        alignItems: "flex-end",
        gap: 2,
        mb: theme.shell.sectionGap,
      })}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box component="h1" sx={{ typography: "h1", m: 0 }}>
          {title}
        </Box>
        {subtitle && (
          <Box sx={{ color: "text.secondary", mt: 0.5 }}>{subtitle}</Box>
        )}
      </Box>
      {actions}
    </Box>
  );
}

// PanelCount is the number after a panel title ("Queues 5").
export function PanelCount({ children }: { children: ReactNode }) {
  return (
    <Box
      component="span"
      sx={{
        typography: "mono",
        color: "text.secondary",
        fontWeight: 400,
        ml: 0.75,
      }}
    >
      {children}
    </Box>
  );
}

export function Panel({
  title,
  count,
  actions,
  children,
  sx,
}: {
  title?: ReactNode;
  count?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  sx?: SxProps<Theme>;
}) {
  const titleId = useId();
  return (
    <Box
      component={title ? "section" : "div"}
      aria-labelledby={title ? titleId : undefined}
      sx={[
        {
          bgcolor: "background.paper",
          border: 1,
          borderColor: "divider",
          borderRadius: 1,
          overflow: "hidden",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {title && (
        <Box
          sx={(theme) => ({
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            minHeight: theme.shell.density.panelHead,
            px: 1.5,
            borderBottom: 1,
            borderColor: "divider",
          })}
        >
          <Box
            component="h2"
            sx={{ m: 0, fontSize: "inherit", fontWeight: 600 }}
          >
            {/* The region is named by the title alone, not its count. */}
            <span id={titleId}>{title}</span>
            {count !== undefined && <PanelCount>{count}</PanelCount>}
          </Box>
          <Box sx={{ flex: 1 }} />
          {actions}
        </Box>
      )}
      {children}
    </Box>
  );
}
