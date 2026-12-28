import type { Request, Response } from "express";
import { AppError, ok, pageMeta } from "../../utils/http.js";
import { notify } from "../notification/notification.model.js";
import { Package } from "./package.model.js";
import * as service from "./package.service.js";

const send = (res: Response, r: Awaited<ReturnType<typeof service.listPackages>>) =>
  ok(res, r.items, "OK", 200, pageMeta(r.page, r.limit, r.total));

export async function list(req: Request, res: Response) {
  send(res, await service.listPackages(req.query, await service.publicFilter()));
}

export async function details(req: Request, res: Response) {
  ok(res, await service.getPublicPackage(String(req.params.id)));
}

export async function manage(req: Request, res: Response) {
  const base: Record<string, unknown> = { isDeleted: false };
  if (req.user.role === "manager") base.managerId = req.user.id;
  send(res, await service.listPackages(req.query, base));
}

export async function manageOne(req: Request, res: Response) {
  ok(res, await service.findOwned(String(req.params.id), req.user));
}

export async function create(req: Request, res: Response) {
  await service.assertCategory(req.body.category);
  ok(res, await Package.create({ ...req.body, managerId: req.user.id }), "Package created", 201);
}

export async function update(req: Request, res: Response) {
  const pkg = await service.findOwned(String(req.params.id), req.user);
  if (req.user.role === "manager") {
    delete req.body.isVisible;
    delete req.body.isFeatured;
  }
  await service.assertCategory(req.body.category);
  pkg.set(req.body);
  await pkg.save();
  ok(res, pkg, "Package updated");
}

export async function remove(req: Request, res: Response) {
  const pkg = await service.findOwned(String(req.params.id), req.user);
  if (!pkg) throw new AppError(404, "Package not found");
  pkg.isDeleted = true;
  await pkg.save();
  if (req.user.role === "admin") {
    await notify(pkg.managerId, "Package removed", `An admin removed "${pkg.name}".`, "/dashboard/manager/packages");
  }
  ok(res, null, "Package deleted. Existing bookings are unchanged.");
}
