import React, { useState } from "react";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import IconButton from "@mui/material/IconButton";
import CircularProgress from "@mui/material/CircularProgress";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";

interface MenuItemAction {
  label: string;
  onClick: () => void;
  disabled: boolean;
}

interface IconButtonAction {
  icon: React.ReactElement;
  tooltip: string;
  onClick: () => void;
  disabled: boolean;
  pending: boolean; // this action is running: a spinner replaces its icon.
}

interface Props {
  menuItemActions: MenuItemAction[];
  // One of the menu's actions is running: a spinner replaces the ⋯ icon.
  menuPending: boolean;
  iconButtonActions: IconButtonAction[];
  showIconButtons: boolean;
}

// A spinner the size of a default (24px) icon, in the button's colour, so a
// disabled button greys it like its icon.
const buttonProgress = <CircularProgress size={24} color="inherit" />;

export default function TableActions(props: Props) {
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);

  const handleMenuClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setMenuAnchor(event.currentTarget);
  };

  const closeMenu = () => setMenuAnchor(null);

  // size="large" is v4's default IconButton padding (12px).
  return (
    <Box sx={{ display: "flex", p: "4px" }}>
      <Tooltip title="More Actions">
        <IconButton
          size="large"
          aria-label="actions"
          sx={{ mr: 1 }}
          onClick={handleMenuClick}
        >
          {props.menuPending ? buttonProgress : <MoreHorizIcon />}
        </IconButton>
      </Tooltip>
      <Menu
        id="action-menu"
        keepMounted
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={closeMenu}
        // MUI v4 placed the first item over the button; MUI 9's Menu opens
        // below it. 26px = list padding (8) + half an item (18).
        anchorOrigin={{ vertical: "center", horizontal: "left" }}
        transformOrigin={{ vertical: 26, horizontal: "left" }}
      >
        {props.menuItemActions.map((action) => (
          <MenuItem
            key={action.label}
            onClick={() => {
              action.onClick();
              closeMenu();
            }}
            disabled={action.disabled}
          >
            {action.label}
          </MenuItem>
        ))}
      </Menu>
      {props.showIconButtons && (
        <Box
          sx={{
            pl: 1,
            borderLeft: 1,
            borderColor: "grey.100",
          }}
        >
          {props.iconButtonActions.map((action) => (
            <Tooltip key={action.tooltip} title={action.tooltip}>
              <IconButton
                size="large"
                onClick={action.onClick}
                disabled={action.disabled}
              >
                {action.pending ? buttonProgress : action.icon}
              </IconButton>
            </Tooltip>
          ))}
        </Box>
      )}
    </Box>
  );
}
