// PROTOTYPE (#29), throwaway: variant B's 404: one pane, the path that
// missed, and the ways back.
import { useLocation } from "react-router";
import Box from "@mui/material/Box";
import { monoFont, paths, ProtoLink, useProto } from "../../shared";
import { Kbd, Pane } from "./ui";

const places = [
  { label: "Queues", to: paths.HOME, desc: "every queue and its tasks" },
  { label: "Servers", to: paths.SERVERS, desc: "workers and what they run" },
  { label: "Schedulers", to: paths.SCHEDULERS, desc: "periodic tasks" },
  { label: "Metrics", to: paths.QUEUE_METRICS, desc: "queues over time" },
];

export default function NotFound() {
  const { tokens } = useProto();
  const { pathname } = useLocation();
  return (
    <Pane sx={{ flex: 1, bgcolor: tokens.canvas, alignItems: "center", justifyContent: "center" }}>
      <Box sx={{ width: 460 }}>
        <Box sx={{ fontFamily: monoFont, fontSize: 13, color: tokens.textMuted }}>404</Box>
        <Box sx={{ fontSize: 20, fontWeight: 600, mt: 0.5 }}>Nothing at this address</Box>
        <Box
          sx={{
            mt: 1.5,
            px: 1.25,
            py: 0.75,
            fontFamily: monoFont,
            fontSize: 12.5,
            bgcolor: tokens.sunken,
            border: `1px solid ${tokens.border}`,
            borderRadius: "6px",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {pathname}
        </Box>
        <Box sx={{ mt: 2.5, border: `1px solid ${tokens.border}`, borderRadius: "6px", bgcolor: tokens.surface }}>
          {places.map((p) => (
            <Box
              key={p.label}
              component={ProtoLink}
              to={p.to}
              sx={{
                display: "flex",
                alignItems: "baseline",
                gap: 1.5,
                px: 1.5,
                py: 1,
                textDecoration: "none",
                color: tokens.text,
                borderBottom: `1px solid ${tokens.border}`,
                "&:last-of-type": { borderBottom: 0 },
                "&:hover": { bgcolor: tokens.sunken },
              }}
            >
              <Box sx={{ fontSize: 13, fontWeight: 600, width: 90 }}>{p.label}</Box>
              <Box sx={{ fontSize: 12.5, color: tokens.textMuted, flex: 1 }}>{p.desc}</Box>
              <Box sx={{ color: tokens.textFaint }}>→</Box>
            </Box>
          ))}
        </Box>
        <Box sx={{ mt: 2, fontSize: 12.5, color: tokens.textMuted }}>
          Looking for a task? Press <Kbd>/</Kbd> and type{" "}
          <Box component="span" sx={{ fontFamily: monoFont }}>
            queue/taskId
          </Box>
          .
        </Box>
      </Box>
    </Pane>
  );
}
