import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { register, User } from "../apps/api/auth";

// Only the local Compose database or the disposable test replica set.
const uri = process.env.MONGO ?? "";
if (
  process.env.NODE_ENV === "production" ||
  process.env.RENDER === "true" ||
  !/^mongodb:\/\/127\.0\.0\.1:\d+\/krik\?replicaSet=(?:rs0&directConnection=true|testset)$/.test(
    uri,
  )
) {
  throw Error(
    "Use the local Compose MONGO URL from .env.example for test logins.",
  );
}
try {
  await mongoose.connect(uri, {
    directConnection: true,
    serverSelectionTimeoutMS: 5000,
  });
  await User.init();
  const run = randomUUID();
  for (const role of ["fan", "admin"]) {
    const email = role + "-" + run + "@example.test";
    const password = randomBytes(18).toString("base64url");
    await register({ email, password, name: "Demo " + role }, role === "admin");
    console.log(role, email, password);
  }
} finally {
  await mongoose.disconnect();
}
