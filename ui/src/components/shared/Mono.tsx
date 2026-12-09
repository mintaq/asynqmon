import { ReactNode } from "react";
import Box from "@mui/material/Box";

// Mono is a name inside running text, set in the mono font: a task ID, a
// task type, a queue name ("Delete queue critical?").
export default function Mono({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ typography: "mono", fontSize: "0.93em" }}>
      {children}
    </Box>
  );
}
