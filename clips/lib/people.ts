// The made-up people of the demo clips. Only *.example addresses.

export const APP = "https://decks.example.com";

export const PEOPLE = {
  maya: { email: "maya@halftone.example", name: "Maya Lindqvist" },
  jonas: { email: "jonas@halftone.example", name: "Jonas Weber" },
  sam: { email: "sam@northwind.example", name: "Sam Carter" },
  emma: { email: "emma@northwind.example", name: "Emma Fischer" },
} as const;

export type Person = (typeof PEOPLE)[keyof typeof PEOPLE];
