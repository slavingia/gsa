# Message to AAMVA about the VICAL: draft

Send through the contact form on AAMVA's Digital Trust Service site (https://vical.dts.aamva.org/). Not sent.

---

Subject: Relying-party use of the VICAL in open-source software

Hello,

I maintain an open-source design concept for a wallet and reader app (`[[REPOSITORY URL]]`). It verifies mobile
driver's licenses under ISO/IEC 18013-5 and uses the VICAL to decide which issuers to trust. Today a developer
downloads the VICAL by hand and loads it into a local build; it is not in the repository and not in any published
build, because I read your terms as not allowing redistribution.

I would like to stay inside your terms and have three questions:

1. May a relying party fetch the current VICAL automatically, for example once a day from a server, and if so is
   there an endpoint and a rate you would prefer?
2. May a relying party include the VICAL, or the IACA certificates from it, in an application it distributes to
   its own users, such as a compiled app or a website bundle?
3. May the VICAL, or the certificates from it, be committed to a public source repository? If not, is publishing
   only their SHA-256 fingerprints acceptable?

I also noticed that California, Hawaii, New Mexico, Puerto Rico and West Virginia issue mobile IDs but were not on
the list I downloaded on `[[DATE YOU DOWNLOADED IT]]`. Is that expected, and should a relying party get those
roots from each jurisdiction directly?

Thank you,
`[[NAME]]`
`[[ORGANIZATION, IF ANY]]`
`[[EMAIL]]`
