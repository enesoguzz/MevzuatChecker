/** Uydurma örnek config. Gerçek cihaz verisi repoya girmez; "GIZLI" geçen her değer maskelenmelidir. */
export const CISCO_SAMPLE = `Building configuration...

Current configuration : 9120 bytes
!
version 17.9
service password-encryption
!
hostname SW-KAT1
!
enable secret 9 $9$GIZLIenable1
enable password GIZLIenable2
!
username admin privilege 15 secret 9 $9$GIZLIuser1
username yedek password 0 GIZLIuser2
!
aaa new-model
tacacs server ISE
 address ipv4 192.0.2.10
 key 7 GIZLItacacs
radius server ISE2
 address ipv4 192.0.2.11 auth-port 1812 acct-port 1813
 key GIZLIradius
!
dot1x system-auth-control
!
crypto pki certificate chain TP-self-signed-1
 certificate self-signed 01
  30820330 30820218 A0030201 02020101 GIZLIC3R
  0D06092A 864886F7
  \tquit
!
key chain OSPF
 key 1
  key-string 7 GIZLIkeychain
!
template MISAFIR-SABLON
 switchport mode access
 access-session closed
 access-session port-control auto
 mab
!
vlan 10
 name KULLANICI
!
vlan 99
 name YONETIM
!
interface Port-channel1
 description Uplink parola: GIZLIaciklama
 switchport mode trunk
!
interface GigabitEthernet0/0
 vrf forwarding Mgmt-vrf
 ip address 192.0.2.20 255.255.255.0
!
interface GigabitEthernet1/0/1
 description Kullanici portu
 switchport access vlan 10
 switchport mode access
 switchport port-security maximum 2
 switchport port-security
 authentication port-control auto
 mab
 dot1x pae authenticator
!
interface GigabitEthernet1/0/2
 switchport access vlan 10
 switchport mode access
!
interface GigabitEthernet1/0/3
 switchport access vlan 10
 switchport mode access
 authentication open
 authentication port-control auto
 mab
!
interface GigabitEthernet1/0/4
 shutdown
!
interface GigabitEthernet1/0/5
!
interface GigabitEthernet1/0/6
 switchport access vlan 99
 source template MISAFIR-SABLON
!
interface GigabitEthernet1/0/7
 switchport mode access
 source template YOK
!
interface GigabitEthernet1/0/8
 switchport trunk allowed vlan 10,20
 switchport trunk allowed vlan add 30-35
 switchport mode trunk
!
interface GigabitEthernet1/0/23
 switchport mode trunk
 channel-group 1 mode active
!
interface Vlan99
 ip address 198.51.100.2 255.255.255.0
 ip ospf message-digest-key 1 md5 7 GIZLIospf
 standby 1 authentication md5 key-string GIZLIhsrp
 standby 2 authentication GIZLIhsrp2
!
ip http server
no ip http secure-server
ip ftp password 7 GIZLIftp
!
archive
 path ftp://yedek:GIZLIurl@192.0.2.30/$h
!
snmp-server community GIZLIro RO 10
snmp-server community GIZLIrw RW
snmp-server host 192.0.2.40 version 2c GIZLItrap
snmp-server host 192.0.2.41 vrf Mgmt-vrf GIZLItrap2 config
snmp-server user izleme GRUP v3 auth sha GIZLIauth priv aes 128 GIZLIpriv
ntp authentication-key 1 md5 GIZLIntp 7
!
banner motd ^C
interface GigabitEthernet9/9/9
 Yetkisiz giris yasaktir. password is GIZLIbanner
^C
!
line con 0
 password 7 GIZLIcon
line vty 0 4
 password 7 GIZLIvty
 transport input ssh
line vty 5 15
 transport input telnet ssh
!
end
`;
