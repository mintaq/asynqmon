import React, { useState } from "react";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import IconButton from "@mui/material/IconButton";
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
}

interface Props {
  menuItemActions: MenuItemAction[];
  iconButtonActions: IconButtonAction[];
  showIconButtons: boolean;
}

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
          <MoreHorizIcon />
        </IconButton>
      </Tooltip>
      <Menu
        id="action-menu"
        keepMounted
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={closeMenu}
        // MUI v4 placed the first item over the button; the new Menu opens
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
                {action.icon}
              </IconButton>
            </Tooltip>
          ))}
        </Box>
      )}
    </Box>
  );
}
