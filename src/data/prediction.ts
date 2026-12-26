import type { CustomFieldType } from "@/common/types";
import type { DataGenerator, IGeneratorState } from "./generator";

export function generateValueForType(
  type: CustomFieldType,
  generator: DataGenerator,
  state: IGeneratorState,
): string {
  switch (type) {
    case "first-name": {
      state.previousFirstName = generator.firstName();
      return state.previousFirstName;
    }
    case "last-name": {
      state.previousLastName = generator.lastName();
      return state.previousLastName;
    }
    case "middle-name":
      return generator.middleName();
    case "full-name": {
      state.previousFirstName = generator.firstName();
      state.previousLastName = generator.lastName();
      return `${state.previousFirstName} ${state.previousLastName}`;
    }
    case "prefix":
      return generator.prefix();
    case "gender":
      return generator.gender();
    case "date-of-birth":
      return generator.dateOfBirth();
    case "username": {
      state.previousUsername = generator.username();
      return state.previousUsername;
    }
    case "email": {
      return generator.scrambledWord(5, 10).toLowerCase() + "@example.com";
    }
    case "telephone":
      return generator.phoneNumber();
    case "address":
      return generator.streetAddress();
    case "secondary-address":
      return generator.secondaryAddress();
    case "city":
      return generator.city();
    case "state":
      return generator.state();
    case "country":
      return generator.country();
    case "number":
      return String(generator.randomNumber(1, 1000));
    case "date":
      return generator.date();
    case "url":
      return generator.url();
    case "organization":
      return generator.organization();
    case "job-title":
      return generator.jobTitle();
    case "bio":
      return generator.bio();
    case "credit-card-number":
      return generator.creditCardNumber();
    case "credit-card-cvv":
      return generator.creditCardCVV();
    case "password-faker":
      return generator.password();
    case "text":
      return generator.phrase(20);
    case "price":
      return generator.price();
    case "pin":
      return generator.pin();
    case "ip-address":
      return generator.ipAddress();
    case "domain-name":
      return generator.domainName();
    case "uuid":
      return generator.uuid();
    case "color":
      return generator.color();
    case "avatar-url":
      return generator.avatarUrl();
    case "lorem-sentence":
      return generator.loremSentence();
    case "product-name":
      return generator.productName();
    case "product-description":
      return generator.productDescription();
    case "company-tagline":
      return generator.companyTagline();
    case "iban":
      return generator.iban();
    case "account-number":
      return generator.accountNumber();
    case "routing-number":
      return generator.routingNumber();
    case "alphanumeric":
      return generator.alphanumeric("LLLlllDDD");
    case "randomized-list":
      return generator.phrase(10); // needs field config; TF can't provide it
    case "regex":
      return generator.phrase(10); // needs template; TF can't provide it
    default:
      return generator.phrase(20);
  }
}
