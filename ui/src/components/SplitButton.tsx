import React from "react";
import Button from "@mui/material/Button";
import ButtonGroup from "@mui/material/ButtonGroup";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import Grow from "@mui/material/Grow";
import Paper from "@mui/material/Paper";
import Popper from "@mui/material/Popper";
import MenuItem, { menuItemClasses } from "@mui/material/MenuItem";
import MenuList from "@mui/material/MenuList";
import { SxProps, Theme } from "@mui/material/styles";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import { isDarkTheme } from "../theme";

interface Option {
  label: string;
  key: string;
}

interface Props {
  options: Option[];
  initialSelectedKey: string;
  onSelect: (key: string) => void;
}

const buttonSx: SxProps<Theme> = (theme) => ({
  bgcolor: isDarkTheme(theme) ? "grey.A400" : "background.default",
  color: "text.primary",
  "&:hover": {
    bgcolor: "action.hover",
  },
});

// MUI v4 shaded the selected item grey (action.selected), the new MUI tints
// it with the primary colour.
const menuItemSx: SxProps<Theme> = {
  [`&.${menuItemClasses.selected}, &.${menuItemClasses.selected}:hover`]: {
    bgcolor: "action.selected",
  },
};

export default function SplitButton(props: Props) {
  const [open, setOpen] = React.useState<boolean>(false);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const [selectedKey, setSelectedKey] = React.useState<string>(
    props.initialSelectedKey
  );

  const handleMenuItemClick = (
    event: React.MouseEvent<HTMLLIElement, MouseEvent>,
    key: string
  ) => {
    setSelectedKey(key);
    setOpen(false);
    props.onSelect(key);
  };

  const handleToggle = () => {
    setOpen((prevOpen) => !prevOpen);
  };

  const handleClose = (event: MouseEvent | TouchEvent) => {
    if (
      anchorRef.current &&
      anchorRef.current.contains(event.target as HTMLElement)
    ) {
      return;
    }
    setOpen(false);
  };

  const selectedOpt = props.options.find((opt) => opt.key === selectedKey);

  // color="inherit" keeps the grey divider between the two buttons (MUI v4's
  // default); the new MUI's default colour, primary, draws it in primary.dark.
  return (
    <>
      <ButtonGroup
        variant="contained"
        color="inherit"
        ref={anchorRef}
        aria-label="split button"
        size="small"
        disableElevation
      >
        <Button sx={buttonSx}>
          {selectedOpt ? selectedOpt.label : "Select Option"}
        </Button>
        <Button
          size="small"
          aria-controls={open ? "split-button-menu" : undefined}
          aria-expanded={open ? "true" : undefined}
          aria-label="select option"
          aria-haspopup="menu"
          onClick={handleToggle}
          sx={buttonSx}
        >
          <ArrowDropDownIcon />
        </Button>
      </ButtonGroup>
      <Popper
        open={open}
        anchorEl={anchorRef.current}
        role={undefined}
        transition
        disablePortal
        sx={{ zIndex: 2 }}
      >
        {({ TransitionProps, placement }) => (
          <Grow
            {...TransitionProps}
            style={{
              transformOrigin:
                placement === "bottom" ? "center top" : "center bottom",
            }}
          >
            <Paper>
              <ClickAwayListener onClickAway={handleClose}>
                <MenuList id="split-button-menu">
                  {props.options.map((opt) => (
                    <MenuItem
                      key={opt.key}
                      selected={opt.key === selectedKey}
                      sx={menuItemSx}
                      onClick={(event) => handleMenuItemClick(event, opt.key)}
                    >
                      {opt.label}
                    </MenuItem>
                  ))}
                </MenuList>
              </ClickAwayListener>
            </Paper>
          </Grow>
        )}
      </Popper>
    </>
  );
}
