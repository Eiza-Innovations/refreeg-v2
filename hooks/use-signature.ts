"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { signPetitionQuick } from "@/actions/petitions/sign-petition-actions";
import { toast } from "@/hooks/use-toast";
import type { SignPetitionInput } from "@/types/petition-types";

export function useSignature() {
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: async (input: SignPetitionInput) => {
      const { error } = await signPetitionQuick(input);
      if (error) throw new Error(error);
    },
    onSuccess: () => {
      toast({
        title: "Thank you for your signature!",
        description: "Your contribution will make a difference.",
      });
      router.refresh();
    },
    onError: (error) => {
      toast({
        title: "Unable to process signature",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const createUserSignature = (input: SignPetitionInput) =>
    mutation.mutateAsync(input).then(
      () => true,
      () => false,
    );

  return { isLoading: mutation.isPending, createUserSignature };
}
