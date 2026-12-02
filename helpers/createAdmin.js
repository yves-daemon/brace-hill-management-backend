import "dotenv/config";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import mongoose from "mongoose";
import connectDb from "../config/connect.js";
import User from "../models/User.js";
import { hashPassword, normalizeEmail, validEmail, validPassword } from "./auth.js";

async function promptForAdmin() {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("Run create-admin in an interactive terminal.");
  }

  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (hidden) done();
      else stdout.write(chunk, encoding, done);
    },
  });
  const reader = createInterface({ input: stdin, output, terminal: true, historySize: 0 });
  const cancellation = new AbortController();
  reader.on("SIGINT", () => reader.close());
  reader.on("close", () => cancellation.abort());
  const question = (message) => reader.question(message, { signal: cancellation.signal });

  async function secret(message) {
    hidden = true;
    stdout.write(message);
    try {
      return await question("");
    } finally {
      hidden = false;
      stdout.write("\n");
    }
  }

  try {
    let name;
    do {
      name = (await question("Administrator name: ")).trim();
      if (!name || name.length > 80) console.log("Use 1 to 80 characters.");
    } while (!name || name.length > 80);

    let email;
    do {
      email = normalizeEmail(await question("Administrator email: "));
      if (!validEmail(email)) console.log("Enter a valid email address.");
    } while (!validEmail(email));

    while (true) {
      const password = await secret("Administrator password (hidden): ");
      if (!validPassword(password)) {
        console.log("Use at least 10 characters including a letter and a number, and at most 72 bytes.");
        continue;
      }
      if (password === await secret("Confirm password (hidden): ")) {
        return { name, email, password };
      }
      console.log("Passwords do not match. Try again.");
    }
  } finally {
    reader.close();
  }
}

try {
  const { name, email, password } = await promptForAdmin();
  await connectDb();
  await User.init();
  if (await User.exists({ email })) {
    console.error("An account already uses this email.");
    process.exitCode = 1;
  } else {
    await User.create({ name, email, role: "admin", passwordHash: await hashPassword(password) });
    console.log("Administrator account created.");
  }
} catch (error) {
  if (error.name === "AbortError") {
    console.log("\nAdministrator setup canceled.");
    process.exitCode = 130;
  } else {
    console.error(error.code === 11000
      ? "An account already uses this email."
      : error.name === "Error" ? error.message : `Administrator setup failed: ${error.name}`);
    process.exitCode = 1;
  }
} finally {
  await mongoose.disconnect();
}

