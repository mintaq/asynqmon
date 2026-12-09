// PROTOTYPE (#29), throwaway: variant A's 404, as a console prints it.
import { useLocation } from "react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { paths, ProtoLink, useProto, useQueueNames, queueDetailsPath } from "../../shared";
import { Page, Panel } from "./ui";
import { monoFont } from "../../shared";

export default function NotFound() {
  const { pathname } = useLocation();
  const { tokens } = useProto();
  const { data: queues = [] } = useQueueNames({ poll: false });
  return (
    <Page maxWidth={720}>
      <Panel sx={{ mt: 6 }}>
        <Box sx={{ px: 2.5, py: 2.5 }}>
          <Box sx={{ fontFamily: monoFont, fontSize: 12, color: "text.secondary" }}>404</Box>
          <Box sx={{ fontSize: 18, fontWeight: 600, mt: 0.5 }}>Page not found</Box>
          <Box sx={{ color: "text.secondary", mt: 0.75 }}>
            Nothing lives at{" "}
            <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary", bgcolor: tokens.sunken, px: 0.5, borderRadius: "3px" }}>
              {pathname}
            </Box>
            .
          </Box>
          <Box sx={{ display: "flex", gap: 1, mt: 2 }}>
            <Button variant="contained" component={ProtoLink} to={paths.HOME}>
              Go to Queues
            </Button>
          </Box>
        </Box>
        {queues.length > 0 && (
          <Box sx={{ borderTop: 1, borderColor: "divider", px: 2.5, py: 1.5, bgcolor: tokens.sunken }}>
            <Box sx={{ fontSize: 12, color: "text.secondary", mb: 0.75 }}>Or jump to a queue</Box>
            <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
              {queues.map((q) => (
                <Box
                  key={q}
                  component={ProtoLink}
                  to={queueDetailsPath(q)}
                  sx={{ fontFamily: monoFont, fontSize: 12, px: 1, py: 0.25, border: `1px solid ${tokens.border}`, borderRadius: "4px", bgcolor: "background.paper", color: "text.primary", textDecoration: "none", "&:hover": { borderColor: "primary.main", color: "primary.main" } }}
                >
                  {q}
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Panel>
    </Page>
  );
}
