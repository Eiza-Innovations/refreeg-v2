"use client";

import { useState } from "react";
import {
  MoreHorizontal,
  Trash2,
  User,
  UserCheck,
  UserCog,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmUserActionDialog } from "./ConfirmUserActionDialog";
import type { UserActionType, UserActionsProps } from "@/types/role-types";

// Design-token focus colors; the shared menu item defaults to the legacy navy accent.
const MENU_ITEM = "focus:bg-bone focus:text-ink";

/** Row menu for one user; each choice opens the confirm dialog. */
export function UserActions({ user, currentUserRole }: UserActionsProps) {
  const [action, setAction] = useState<UserActionType | null>(null);
  const isAdmin = currentUserRole === "admin";
  const targetIsAdmin = user.role === "admin";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="bare"
            size="icon"
            className="text-ink/60 hover:bg-bone hover:text-ink"
          >
            <MoreHorizontal className="h-4 w-4" />
            <span className="sr-only">Actions</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="border-hairline bg-surface text-ink shadow-subtle"
        >
          <DropdownMenuLabel className="text-xs text-ink/50">
            Actions
          </DropdownMenuLabel>

          {isAdmin && !targetIsAdmin && (
            <>
              {user.role === "manager" ? (
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => setAction("remove_manager")}
                >
                  <User className="mr-2 h-4 w-4" />
                  Remove manager role
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => setAction("appoint_manager")}
                >
                  <UserCog className="mr-2 h-4 w-4" />
                  Appoint as manager
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
            </>
          )}

          {!targetIsAdmin && (
            <>
              {user.is_blocked ? (
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => setAction("unblock")}
                >
                  <UserCheck className="mr-2 h-4 w-4" />
                  Unblock user
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => setAction("block")}
                >
                  <UserX className="mr-2 h-4 w-4" />
                  Block user
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setAction("delete")}
                className="text-rust focus:bg-rust/10 focus:text-rust"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete user
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmUserActionDialog
        user={user}
        action={action}
        onOpenChange={(open) => !open && setAction(null)}
      />
    </>
  );
}
