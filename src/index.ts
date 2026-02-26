import { app } from "./app";
import { initDB } from "./db";
import dotenv from "dotenv";

dotenv.config();

const PORT = process.env.PORT || 3000;

async function main() {
  await initDB();
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📍 POST http://localhost:${PORT}/identify`);
  });
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
