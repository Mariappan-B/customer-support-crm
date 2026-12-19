import type { Request, Response } from 'express';
import * as schemas from '../schemas';
import { serializeAdminUser } from './serialize';
import { inviteUser } from './service';
import { userService } from './userService';

const id = (req: Request) => schemas.idSchema.parse(req.params.id);

export const userController = {
  async list(req: Request, res: Response) {
    res.json(await userService.list(schemas.userQuery.parse(req.query)));
  },

  async get(req: Request, res: Response) {
    res.json(await userService.get(id(req)));
  },

  async invite(req: Request, res: Response) {
    const data = schemas.inviteSchema.parse(req.body);
    const { user, inviteToken, inviteExpiresAt } = await inviteUser(data);
    // The raw invite token is returned exactly once to the administrator and
    // only its SHA-256 hash is stored in the database.
    res.status(201).json({
      user: serializeAdminUser(user),
      inviteToken,
      inviteExpiresAt,
      invitePath: `/?invite=${encodeURIComponent(inviteToken)}`,
    });
  },

  async status(req: Request, res: Response) {
    const data = schemas.userStatusUpdate.parse(req.body);
    res.json(await userService.updateStatus(req.auth!.user.id, id(req), data));
  },

  async role(req: Request, res: Response) {
    const data = schemas.userRoleUpdate.parse(req.body);
    res.json(await userService.updateRole(req.auth!.user.id, id(req), data));
  },

  async agent(req: Request, res: Response) {
    const data = schemas.userAgentUpdate.parse(req.body);
    res.json(await userService.linkAgent(id(req), data));
  },
};
