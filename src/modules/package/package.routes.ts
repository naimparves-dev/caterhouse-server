import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import * as c from "./package.controller.js";
import { createPackageSchema, updatePackageSchema } from "./package.validation.js";

export const packageRoutes = Router();
const staff = [authenticate, authorize("manager", "admin")];

packageRoutes.get("/", c.list);
packageRoutes.get("/manage", ...staff, c.manage);
packageRoutes.get("/manage/:id", ...staff, c.manageOne);
packageRoutes.get("/:id", c.details);
packageRoutes.post("/", authenticate, authorize("manager"), validate(createPackageSchema), c.create);
packageRoutes.patch("/:id", ...staff, validate(updatePackageSchema), c.update);
packageRoutes.delete("/:id", ...staff, c.remove);
