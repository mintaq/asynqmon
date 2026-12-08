import React from "react";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";

export default function PageNotFoundView() {
  return (
    <Container maxWidth="lg" sx={{ pt: 4, pb: 4 }}>
      <Grid container spacing={3}>
        <Grid size={12}>
          <Typography variant="h5" align="center" sx={{ fontWeight: "bold" }}>
            Oops!
          </Typography>
          <Typography variant="subtitle1" color="textSecondary" align="center">
            404 - Page Not Found
          </Typography>
        </Grid>
      </Grid>
    </Container>
  );
}
