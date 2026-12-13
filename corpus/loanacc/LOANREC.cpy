      * LOANREC.CPY — SYSLIB RECORD LAYOUT FOR LOAN ACCRUAL
       01  LOAN-INPUT-RECORD.
           05  LN-PRINCIPAL         PIC S9(9)V99 COMP-3.
           05  LN-ANNUAL-RATE       PIC 9V9(5)   COMP-3.
           05  LN-TERM-MONTHS       PIC 9(3)     COMP.
           05  LN-DAYS-LATE         PIC 9(3)     COMP.

       01  LOAN-OUTPUT-RECORD.
           05  LN-OUT-INTEREST      PIC S9(9)V99 COMP-3.
           05  LN-OUT-LATE-FEE      PIC S9(7)V99 COMP-3.
           05  LN-OUT-TOTAL-DUE     PIC S9(9)V99 COMP-3.
           05  LN-SIZE-ERROR-FLAG   PIC X(1)     VALUE 'N'.
           05  LN-TIER-CODE         PIC X(12).
