import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";

const app = express();
const port = Number(process.env.PORT || 8080);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: false }));
app.use(express.json({ limit: "32kb" }));

app.get("/health", (_request, response) => {
  response.status(200).json({
    service: "ultron-vpn-control-plane",
    status: "ok",
    stage: "foundation",
    gatewayConfigured: false
  });
});

app.use((_request, response) => {
  response.status(404).json({ error: "not_found" });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`ULTRON VPN API listening on ${port}`);
});
