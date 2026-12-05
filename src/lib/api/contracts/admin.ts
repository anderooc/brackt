/*
 * brackt - Collegiate club volleyball tournament hub
 * Copyright (C) 2026 Andrew Chang
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import type { UserRole } from "@/types";

export type AdminContentFlagContract = {
  id: string;
  area: string;
  text: string;
  blockedWord: string;
  resolvedAt: string | null;
  createdAt: string;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
};

export type AdminFlagsListContract = {
  flags: AdminContentFlagContract[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type AdminFlagMutationResultContract = {
  success: true;
};

export type AdminUserContract = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  disabledAt: string | null;
  createdAt: string;
};

export type AdminUsersListContract = {
  users: AdminUserContract[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type AdminUserRoleUpdateResultContract = {
  success: true;
  user: AdminUserContract;
};
