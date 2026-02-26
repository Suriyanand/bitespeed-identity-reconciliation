import express, { Request, Response, NextFunction } from "express";
import { identifyContact } from "./identifyService";
import { IdentifyRequest } from "./types";

export const app = express();

app.use(express.json());

app.use((_req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  next();
});

// Health check
app.get("/", (_req: Request, res: Response) => {
  res.json({ status: "ok", message: "BiteSpeed Identity Reconciliation Service" });
});

// Main endpoint
app.post("/identify", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body: IdentifyRequest = req.body;

    // Basic validation
    if (body.email === undefined && body.phoneNumber === undefined) {
      res.status(400).json({ error: "At least one of email or phoneNumber is required" });
      return;
    }

    const result = await identifyContact(body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Error:", err.message);
  res.status(500).json({ error: "Internal server error" });
});
