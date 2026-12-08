import React, { useState } from "react";
import { Link, useHistory } from "react-router-dom";
import { emphasize, styled } from "@mui/material/styles";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Chip from "@mui/material/Chip";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { paths as getPaths, queueDetailsPath } from "../paths";
import { isDarkTheme } from "../theme";

// The cast keeps Chip's `component` prop, which styled() drops from the type.
const StyledBreadcrumb = styled(Chip)(({ theme }) => ({
  backgroundColor: isDarkTheme(theme)
    ? theme.palette.grey.A400
    : theme.palette.background.default,
  height: theme.spacing(3),
  color: theme.palette.text.secondary,
  fontWeight: 400,
  "&:hover, &:focus": {
    backgroundColor: theme.palette.action.hover,
  },
  "&:active": {
    boxShadow: theme.shadows[1],
    backgroundColor: emphasize(theme.palette.action.hover, 0.12),
  },
})) as typeof Chip;

interface Props {
  // All queue names.
  queues: string[];
  // Name of the queue currently selected.
  queueName: string;
  // ID of the task currently selected (optional).
  taskId?: string;
}

export default function QueueBreadcrumbs(props: Props) {
  const history = useHistory();
  const [anchorEl, setAnchorEl] = useState<null | Element>(null);
  const paths = getPaths();

  const handleClick = (event: React.MouseEvent<Element, MouseEvent>) => {
    event.preventDefault();
    setAnchorEl(event.currentTarget);
  };

  const closeMenu = () => {
    setAnchorEl(null);
  };

  return (
    <>
      <Breadcrumbs aria-label="breadcrumb">
        <StyledBreadcrumb
          component={Link}
          to={paths.HOME}
          label="Queues"
          onClick={() => history.push(paths.HOME)}
        />
        <StyledBreadcrumb
          label={props.queueName}
          deleteIcon={<ExpandMoreIcon />}
          onClick={handleClick}
          onDelete={handleClick}
        />
        {props.taskId && <StyledBreadcrumb label={`task:${props.taskId}`} />}
      </Breadcrumbs>
      <Menu
        id="queue-breadcrumb-menu"
        anchorEl={anchorEl}
        keepMounted
        // MUI v4 centred the first item on the chip; the new Menu opens
        // below it. 26px = list padding (8) + half an item (36 / 2).
        anchorOrigin={{ vertical: "center", horizontal: "left" }}
        transformOrigin={{ vertical: 26, horizontal: "left" }}
        open={Boolean(anchorEl)}
        onClose={closeMenu}
      >
        {props.queues.sort().map((qname) => (
          <MenuItem
            key={qname}
            onClick={() => {
              history.push(queueDetailsPath(qname));
              closeMenu();
            }}
          >
            {qname}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
