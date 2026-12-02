import express from "express";
import { registerBroker, loginBroker, getMe, telegramSync } from "../controllers/authBrokerController.js";
import { authenticate } from "../middleware/auth.js";
import { auth } from "../lib/auth.js";
import { toNodeHandler } from "better-auth/node";

const authRouter = express.Router();

// B2B Ethiopian Broker Authentication Endpoints
authRouter.post('/register-broker', express.json(), registerBroker);
authRouter.post('/login-broker', express.json(), loginBroker);
authRouter.post('/telegram-sync', express.json(), telegramSync);
authRouter.get('/me', authenticate, getMe);

// BetterAuth Catch-All for OAuth / Legacy Web Sessions
authRouter.all("*", toNodeHandler(auth));

export default authRouter;
