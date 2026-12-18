"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { BankComboboxProps } from "@/types/payout-types";

export function BankCombobox({
  label,
  placeholder,
  options,
  value,
  disabled,
  onSelect,
}: BankComboboxProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col space-y-2">
      <Eyebrow className="text-ink/45">{label}</Eyebrow>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="surface"
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            className="h-11 w-full justify-between rounded-md bg-bone font-normal shadow-subtle"
            disabled={disabled}
          >
            {value || placeholder}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-ink/40" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] rounded-lg border-hairline bg-surface p-0 text-ink shadow-elevated">
          <Command className="bg-surface text-ink">
            <CommandInput
              placeholder={`Search ${label.toLowerCase()}...`}
              className="text-ink placeholder:text-ink/35"
            />
            <CommandList>
              <CommandEmpty>Nothing found.</CommandEmpty>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={`${option.code}-${option.name}`}
                    value={option.name}
                    className="rounded-md text-ink data-[selected=true]:bg-bone data-[selected=true]:text-ink"
                    onSelect={(current) => {
                      onSelect(current === value ? "" : current);
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        value === option.name ? "opacity-100" : "opacity-0",
                      )}
                    />
                    {option.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
