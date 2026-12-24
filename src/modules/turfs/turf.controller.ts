// HTTP layer for turfs.
import { asyncHandler, ok, requireUser } from "../../lib/http.js";
import { idParams, turfQuery, turfSchema, turfUpdateSchema } from "../../schemas.js";
import * as service from "./turf.service.js";

export const list = asyncHandler(async (req, res) => {
  const result = await service.listTurfs(turfQuery.parse(req.query));
  ok(res, result, "OK");
});

export const getOne = asyncHandler(async (req, res) => {
  const turf = await service.getTurf(idParams.parse(req.params).id);
  ok(res, { turf }, "OK");
});

export const create = asyncHandler(async (req, res) => {
  const input = turfSchema.parse(req.body);
  const turf = await service.createTurf(requireUser(req).id, input);
  ok(res, { turf }, "Turf created", 201);
});

export const update = asyncHandler(async (req, res) => {
  const input = turfUpdateSchema.parse(req.body);
  const turf = await service.updateTurf(idParams.parse(req.params).id, requireUser(req), input);
  ok(res, { turf }, "Turf updated");
});

export const remove = asyncHandler(async (req, res) => {
  await service.deleteTurf(idParams.parse(req.params).id, requireUser(req));
  ok(res, null, "Turf deleted");
});

export const mine = asyncHandler(async (req, res) => {
  const turfs = await service.myTurfs(requireUser(req).id);
  ok(res, { turfs }, "OK");
});
