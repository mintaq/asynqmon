import { useId } from "react";
import { Link as RouterLink, useLocation } from "react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { Page, Panel } from "../components/shared/Panel";
import { useQueueNames } from "../hooks/queueQueries";
import { paths, queueDetailsPath } from "../paths";

// The 404 page: says which path doesn't exist, then offers the way back to
// Queues and a link to every queue.
export default function PageNotFoundView() {
  const { pathname } = useLocation();
  const jumpId = useId();
  // Only feeds the jump list, so it isn't polled.
  const { data: queues = [] } = useQueueNames({ poll: false });
  return (
    <Page>
      <Box sx={{ maxWidth: 664, mx: "auto", mt: 6 }}>
        <Panel>
          <Box sx={{ px: 2.5, py: 2.5 }}>
            <Box sx={{ typography: "mono", color: "text.secondary" }}>404</Box>
            <Box component="h1" sx={{ typography: "h2", m: 0, mt: 0.5 }}>
              Page not found
            </Box>
            <Box sx={{ color: "text.secondary", mt: 0.75 }}>
              Nothing lives at{" "}
              <Box
                component="code"
                sx={(theme) => ({
                  typography: "mono",
                  color: "text.primary",
                  bgcolor: "background.sunken",
                  px: 0.5,
                  borderRadius: `${theme.shell.radius.chip}px`,
                })}
              >
                {pathname}
              </Box>
              .
            </Box>
            <Button
              variant="contained"
              size="small"
              component={RouterLink}
              to={paths.HOME}
              sx={{ mt: 2 }}
            >
              Go to Queues
            </Button>
          </Box>
          {queues.length > 0 && (
            <Box
              component="nav"
              aria-labelledby={jumpId}
              sx={{
                borderTop: 1,
                borderColor: "divider",
                bgcolor: "background.sunken",
                px: 2.5,
                py: 1.5,
              }}
            >
              <Box
                id={jumpId}
                sx={{ typography: "caption", color: "text.secondary", mb: 0.75 }}
              >
                Or jump to a queue
              </Box>
              <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
                {queues.map((qname) => (
                  <Box
                    key={qname}
                    component={RouterLink}
                    to={queueDetailsPath(qname)}
                    sx={(theme) => ({
                      typography: "mono",
                      px: 1,
                      py: 0.25,
                      border: 1,
                      borderColor: "divider",
                      borderRadius: `${theme.shell.radius.chip}px`,
                      bgcolor: "background.paper",
                      color: "text.primary",
                      textDecoration: "none",
                      "&:hover": {
                        borderColor: "primary.main",
                        color: "primary.main",
                      },
                    })}
                  >
                    {qname}
                  </Box>
                ))}
              </Box>
            </Box>
          )}
        </Panel>
      </Box>
    </Page>
  );
}
