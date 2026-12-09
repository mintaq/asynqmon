import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { QueueLocation } from "../api";
import { monoCellSx } from "./tableStyles";

interface Props {
  queueLocations: QueueLocation[];
}

// Where each queue lives in a Redis Cluster: its key slot and nodes.
export default function QueueLocationTable(props: Props) {
  return (
    <Table size="small" aria-label="Queue locations">
      <TableHead>
        <TableRow>
          <TableCell sx={{ width: "25%" }}>Queue</TableCell>
          <TableCell sx={{ width: 120 }}>Key slot</TableCell>
          <TableCell>Nodes</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {props.queueLocations.map((loc) => (
          <TableRow key={loc.queue}>
            <TableCell component="th" scope="row" sx={monoCellSx}>
              {loc.queue}
            </TableCell>
            <TableCell sx={monoCellSx}>{loc.keyslot}</TableCell>
            <TableCell sx={{ typography: "mono", color: "text.secondary" }}>
              {loc.nodes.join(", ")}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
