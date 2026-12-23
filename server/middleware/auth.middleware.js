import logger from "../utils/logger.js";
import jwt from "jsonwebtoken";

/**
 * Middleware to verify JWT token and authenticate user
 */
export const authenticateToken = (req, res, next) => {
  try {
    // Get token from header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN

    if (!token) {
      logger.error("Authentication failed: no token provided", null, {}, "AUTH");
      return res.status(401).json({error: "Access token required"});
    }
    // Verify token
    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
      if (err) {
        logger.error("🔒 Auth failed: Token verification error", err, {}, "AUTH");

        if (err.name === "TokenExpiredError") {
          return res.status(401).json({
            error: "Token has expired",
            code: "TOKEN_EXPIRED",
          });
        }

        if (err.name === "JsonWebTokenError") {
          return res.status(403).json({
            error: "Invalid token",
            code: "INVALID_TOKEN",
            details: err.message,
          });
        }

        return res.status(403).json({error: "Invalid or expired token"});
      }

      // console.log("✅ Auth successful for user:", user.userId, user.email);
      req.user = user;
      next();
    });
  } catch (error) {
    logger.error("Auth middleware error", error, {}, "AUTH");
    res.status(500).json({error: "Authentication failed"});
  }
};

/**
 * Generate JWT token for user
 */
export const generateToken = (userId, email) => {
  return jwt.sign({userId, email}, process.env.JWT_SECRET, {expiresIn: "7d"});
};
