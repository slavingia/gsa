/**
 * Give a payer your tax number
 * @form IRS Form W-9
 * @sign Under penalties of perjury, I
 * certify that the number on this form
 * is my correct taxpayer identification
 * number, that I am a U.S. citizen or
 * other U.S. person, that any FATCA
 * code I entered is correct, and that I
 * am not subject to backup withholding
 * unless I say so here.
 * @without the exemption codes and
 * account numbers
 */
type TaxpayerNumberRequest = {
  name: FullName;
  /** Is there a business name? */
  businessName?: string;
  /** How are you taxed? */
  taxed:
    | {
        as: 'Individual or sole proprietor';
        number: SocialSecurityNumber;
      }
    | {
        as:
          | 'C corporation'
          | 'S corporation'
          | 'Partnership'
          | 'Trust or estate'
          | 'LLC taxed as a C corporation'
          | 'LLC taxed as an S corporation'
          | 'LLC taxed as a partnership';
        ein: EIN;
      };
  address: MailingAddress;
  /** Has the IRS told you that you’re
   *  subject to backup withholding? */
  backupWithholding: boolean;
};
