// The names a form's types can use. Add this file to a project and an editor will check a form as it is written.
// A personal design concept, not an official GSA or Login.gov schema. https://slavingia.github.io/gsa/schema/

// Date is TypeScript's own name, so it isn't here. In a record it is text, like 1988-03-14. Document is a browser's
// name too: leave "dom" out of "lib" where the forms are.

// Facts America may already hold. Filled in when it does, asked when it doesn't.
/** From your verified ID. */
declare type FullName = string;
/** From your verified ID. */
declare type BirthDate = string;
/** You confirmed it by mail. */
declare type MailingAddress = string;
/** From your marriage record. */
declare type SpouseName = string;
/** From your marriage record. */
declare type MarriageDate = string;
/** From the Department of Defense. */
declare type ServiceBranch = string;
/** From the National Archives. */
declare type DischargeType = string;
/** Goes with your verified identity. */
declare type SocialSecurityNumber = 'sent with the verified identity';
/** From Family. */
declare type ChildName = string;
/** From Family. */
declare type ChildBirthDate = string;

// Typed by the person, and kept only when it is what the type says.
/** Like A longer sample answer. */
declare type LongText = string;
/** Like Morgan Lee */
declare type PersonName = string;
/** Like 12 Sample St, Ogden, UT 84401 */
declare type Address = string;
/** Like jordan@example.com */
declare type Email = string;
/** Like 801-555-0142 */
declare type Phone = string;
/** Like 06/2010 */
declare type Month = string;
/** Like 2025 */
declare type Year = number;
/** Like 420 */
declare type Dollars = number;
/** Like 8:30 AM */
declare type Time = string;
/** Like 00-0000000 */
declare type EIN = string;
/** Like 000-00-0000 */
declare type PersonSSN = string;
/** Like 000000000 000123456 */
declare type BankAccount = string;

/** A file, or a record from the wallet. The record holds its name and SHA-256, and the file travels beside it. */
declare type Document = { name: string; sha256: string };
/** The same, and only a picture. */
declare type Photo = { name: string; sha256: string };

/** One of the states, the District of Columbia or a territory. */
declare type State = string;
